/*
 * Écran de la tablette Papote. Écrit en JavaScript ES5 pour le navigateur d'Android 4.4.
 * Les données arrivent de l'app Android par window.Papote.onStatus / onPosts / onReminders ;
 * les actions repartent par window.PapoteAndroid (markSeen, sendHeart, playVoice…).
 */
(function () {
  'use strict';

  // Dessin du SOS : une bouée. C'était un cœur, mais le même cœur rouge veut dire « J'adore » à côté de « OK » (Tanguy, 31/12).
  // Déclaré ici : l'écran « verrouillée » peut le dessiner dès le démarrage.
  var BOUEE = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="5.2">' +
    '<path d="M8.4 5.5a7.4 7.4 0 0 1 7.2 0M18.5 8.4a7.4 7.4 0 0 1 0 7.2M15.6 18.5a7.4 7.4 0 0 1-7.2 0M5.5 15.6a7.4 7.4 0 0 1 0-7.2"/></g></svg>';

  // « de » ou « d' » devant un prénom ou une ville : « d'Anne », « de Julie » (audit du 26/11, Tanguy 27/11).
  function deOuD(nom) { return /^[aeiouyhàâäéèêëîïôöùûü]/i.test(String(nom || '').replace(/^\s+/, '')) ? 'd’' : 'de '; }

  // Appui long : Android (MainActivity) ignore déjà le long clic ; la page empêche aussi le menu du
  // long appui, pour que rien ne sorte jamais de l'écran de Mamie (appui long, 31/10).
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  var IDLE_MS = 90000;   // retour à l'accueil après 1 min 30 sans toucher l'écran
  var FRAME_MS = 12000;  // changement de photo sur l'accueil (rythme « Normal »)
  var SLIDE_MS = 10000;  // défilement tout seul du diaporama (rythme « Normal »)
  // Vitesse des photos choisie par la famille (ap74, Tanguy 17/12) : options.diaporama = 'lent' | 'rapide' (Sync.java),
  // absent = normal. Lent : deux fois plus long ; rapide : un peu plus de la moitié. Vaut pour l'accueil et le diaporama.
  var RYTHMES_PHOTOS = { lent: 2, rapide: 0.6 };
  function rythmePhotos() { return RYTHMES_PHOTOS[options && options.diaporama] || 1; }
  function frameMs() { return Math.round(FRAME_MS * rythmePhotos()); }
  function slideMs() { return Math.round(SLIDE_MS * rythmePhotos()); }
  var JEUX_MS = 5 * 60000; // retour à l'accueil après 5 min sans toucher l'écran dans un jeu (Tanguy, 09/12 : 10 min, trop long)
  var CALM_MS = 4000;    // les flèches et « Accueil » s'effacent après 4 s sans toucher l'écran

  var JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  var MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
    'septembre', 'octobre', 'novembre', 'décembre'];

  var posts = [];
  var photos = [];       // photos seules : le cadre de l'accueil
  var slides = [];       // diaporama : les photos et les vidéos, dans l'ordre des envois
  var photoIndex = 0;
  var frameIndex = 0;
  var overlayQueue = [];
  var overlayPost = null;
  var shownInOverlay = {};
  var idleTimer = null;
  var hasData = false;

  function $(id) { return document.getElementById(id); }
  // Texte changé seulement s'il est différent : réécrire le même texte chaque seconde refait la mise en page
  // et l'affichage de la tablette 24 h sur 24 (audit endurance du 05/11 : 5 réécritures par seconde).
  function setText(el, t) { if (el && el.textContent !== t) el.textContent = t; }
  function android() { return window.PapoteAndroid; }

  // Erreurs de la page notées dans le journal de la tablette (envoyé à la famille).
  window.onerror = function (msg, src, line) {
    try { if (window.PapoteAndroid && window.PapoteAndroid.logError) window.PapoteAndroid.logError(msg + ' @' + src + ':' + line); } catch (e) { /* rien */ }
  };
  function show(el, visible) {
    if (visible) el.removeAttribute('hidden'); else el.setAttribute('hidden', '');
  }
  function isShown(id) { return !$(id).hasAttribute('hidden'); }
  function on(el, event, fn) { el.addEventListener(event, fn, false); }
  function pad(n) { return n < 10 ? '0' + n : String(n); }

  // ---------- Icônes (SVG : les emojis d'Android 4.4 sont incomplets) ----------

  var ICONS = {
    camera: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M9 3 7.2 5H4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.2L15 3H9zm3 5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zm0 2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"/></svg>',
    letter: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1.4 2 7.6 5.6L19.6 7H4.4zM20 8.6l-8 5.9-8-5.9V17h16V8.6z"/></svg>',
    pill: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M4.2 13.4 13.4 4.2a5 5 0 0 1 7.1 7.1l-9.2 9.2a5 5 0 0 1-7.1-7.1zm1.4 1.4a3 3 0 0 0 4.2 4.2l4.2-4.2-4.2-4.2-4.2 4.2z"/></svg>',
    doctor: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7V3z"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7zm0 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M7 4v16l13-8z"/></svg>',
    replay: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 5V1L7 6l5 5V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z"/></svg>',
    heart: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 21s-7.5-4.6-9.6-9C.9 8.8 2.6 5 6.3 4.6 8.6 4.4 10.4 5.6 12 7.6c1.6-2 3.4-3.2 5.7-3 3.7.4 5.4 4.2 3.9 7.4C19.5 16.4 12 21 12 21z"/></svg>'
  };

  function fillIcons() {
    var els = document.querySelectorAll('[data-icon]');
    for (var i = 0; i < els.length; i++) els[i].innerHTML = ICONS[els[i].getAttribute('data-icon')];
  }

  // ---------- Un doigt déjà parti ----------

  // Un envoi ou un rappel s'affiche par-dessus ce que Mamie fait (les jeux surtout, 07/12) : le doigt qui visait
  // « Accueil » ou une carte tombe sur « OK » ou « C'est fait », au même endroit de l'écran, avant qu'elle ait rien vu.
  // La photo se fermait, comptée « vue » chez la famille ; le rappel était « fait » (remise rejouée, 07/12).
  // Pendant la première seconde ou presque, ces deux boutons ne font que bouger un peu (un toucher se voit toujours).
  var GARDE_MS = 700;
  var apparuLe = {};
  function apparu(quoi) { apparuLe[quoi] = Date.now(); }
  function tropTot(quoi, bouton) {
    var depuis = Date.now() - (apparuLe[quoi] || 0);
    if (depuis < 0 || depuis >= GARDE_MS) return false;
    bouton.classList.remove('trop-tot'); void bouton.offsetWidth; bouton.classList.add('trop-tot');
    return true;
  }

  // ---------- Navigation ----------

  function showView(view) {
    var ids = ['view-home', 'view-photos', 'view-setup', 'view-jeux'];
    for (var i = 0; i < ids.length; i++) {
      var v = $(ids[i]);
      // Rien de brusque (03/12, balayage fluide.js) : la vue qui revient (accueil après le diaporama) arrive en fondu.
      if (ids[i] === view && v.hasAttribute('hidden')) { v.classList.remove('entre-doux'); void v.offsetWidth; v.classList.add('entre-doux'); }
      show(v, ids[i] === view);
    }
    if (view !== 'view-photos') stopSlideVideo();
    // Accueil « Proches à appeler » : il revient sur ses deux premiers visages, et le doigt déjà parti n'appelle personne.
    if (view === 'view-home') { visagesPage = 0; apparu('visages'); majAccueil(); }
    placerBatterie();
    resetIdle();
  }

  function resetIdle() {
    clearTimeout(idleTimer);
    if (!isShown('view-home') && !isShown('view-setup')) {
      // Diaporama : retour à l'accueil après 5 minutes sans toucher l'écran.
      // Une vidéo du diaporama en cours de lecture n'est pas coupée : on attend sa fin (au plus 10 min de plus).
      var depuis = Date.now();
      var retour = function () {
        var v = document.querySelector('#view-photos video.slide-vid');
        var enCours = v && isShown('view-photos') && v.style.display !== 'none' && !v.paused && !v.ended;
        if (enCours && Date.now() - depuis < 15 * 60000) { idleTimer = setTimeout(retour, 15000); return; }
        showView('view-home');
      };
      // Jeux : 5 minutes (on réfléchit devant une grille) ; la partie est gardée, « Jeux » la rouvre où elle en était.
      idleTimer = setTimeout(retour, isShown('view-photos') ? 5 * 60000 : isShown('view-jeux') ? JEUX_MS : IDLE_MS);
    }
  }

  // ---------- Horloge, date, mode nuit ----------

  var dimmed = null;

  // Heure sûre ? Sans réseau au démarrage, l'horloge peut repartir de sa date d'usine (vu le 01/11 :
  // « il y a -568 jours »). Tant qu'elle est avant cette date, ou avant la dernière heure vue par la
  // page, on n'affiche ni heure ni date, et ni rappels ni veille ne se déclenchent (Tanguy, 01/11).
  var HEURE_PLANCHER = Date.UTC(2026, 9, 1);
  var heureVue = 0;
  try { heureVue = +localStorage.getItem('papote.heureVue') || 0; } catch (e) { }
  // L'heure d'un serveur, notée par Android à chaque échange déjà fait (Horloge.java, aucune requête de plus) :
  // écart « serveur − tablette » en ms, ou null tant qu'aucun serveur n'a répondu depuis le démarrage.
  // Relu au plus une fois par minute (heureSure est appelée chaque seconde).
  var ecartHeure = null, ecartLu = 0;
  function ecartServeur() {
    var now = Date.now();
    if (now - ecartLu < 60000 && now >= ecartLu) return ecartHeure;
    ecartLu = now;
    ecartHeure = null;
    try {
      var e = android() && android().ecartHeure ? android().ecartHeure() : '';
      if (e !== '' && e !== null && e !== undefined && isFinite(+e)) ecartHeure = +e;
    } catch (err) { }
    return ecartHeure;
  }
  function heureSure() {
    var now = Date.now();
    var ecart = ecartServeur();
    if (ecart !== null) {
      // Un serveur contredit l'horloge de plus de 2 min : heure fausse, le temps qu'Android la remette.
      if (Math.abs(ecart) > 120000) return false;
      // Heure confirmée par un serveur : si la page avait retenu une heure plus tardive (horloge partie un
      // moment dans le futur), ce souvenir est effacé ; sinon l'heure juste resterait refusée des années.
      if (heureVue > now + 60000) {
        heureVue = now;
        try { localStorage.setItem('papote.heureVue', String(now)); } catch (e) { }
      }
    }
    if (now < HEURE_PLANCHER || now < heureVue - 3600000) return false;
    if (now - heureVue > 600000) {
      heureVue = now;
      try { localStorage.setItem('papote.heureVue', String(now)); } catch (e) { }
    }
    return true;
  }

  function tick() {
    var now = new Date();
    suivreGuet();
    suivreNonVues();
    if (carteSansReseau) majSansReseau();
    if (!heureSure()) {
      setText($('clock'), '');
      setText($('setup-clock'), '');
      setText($('date'), 'Papote attend le réseau pour se mettre à l’heure');
      setText($('overlay-clock'), '');
      setText($('moment'), '');
      document.body.classList.remove('night');
      document.body.classList.toggle('video-playing', !!(playing && playing.post.video && !playing.cadre));
      if (dimmed) { dimmed = false; if (android() && android().setDim) android().setDim(false); }
      tenirAccueil();
      return;
    }
    var time = now.getHours() + ':' + pad(now.getMinutes());
    setText($('clock'), time);
    setText($('setup-clock'), time);
    var day = JOURS[now.getDay()];
    setText($('date'), day.charAt(0).toUpperCase() + day.slice(1) + ' ' + now.getDate() +
      (now.getDate() === 1 ? 'er' : '') + ' ' + MOIS[now.getMonth()]);
    // Bandeau bas d'une photo reçue : « Il est 14h24, vendredi 23 octobre ».
    if ($('overlay-clock')) {
      setText($('overlay-clock'), 'Il est ' + now.getHours() + 'h' + pad(now.getMinutes()) + ', ' + day + ' ' +
        now.getDate() + (now.getDate() === 1 ? 'er' : '') + ' ' + MOIS[now.getMonth()]);
    }
    var hour = now.getHours();
    // Le moment de la journée, un repère de plus sous la date.
    if ($('moment')) {
      setText($('moment'), hour >= 5 && hour < 12 ? 'Le matin'
        : hour >= 12 && hour < 18 ? "L'après-midi"
          : hour >= 18 && hour < 22 ? 'Le soir' : 'La nuit');
    }
    var evening = isEvening(hour * 60 + now.getMinutes());
    // classList : les autres marques du corps (débranchée, sans réseau) restent en place.
    document.body.classList.toggle('night', evening);
    document.body.classList.toggle('video-playing', !!(playing && playing.post.video && !playing.cadre));
    // Le soir, l'écran garde son fond noir mais éclaire moins.
    if (evening !== dimmed) {
      dimmed = evening;
      if (android() && android().setDim) android().setDim(evening);
    }
    tenirAccueil();
  }

  // Accueil trop rempli (Tanguy, 03/12) : date sur 2 lignes, anniversaire, appel essayé… La colonne de gauche est
  // mesurée et resserrée par paliers (tablette.css, serre-1 puis serre-2) jusqu'à ce que tout tienne à l'écran.
  // Rien n'est mesuré tant que rien n'a changé (texte, éléments montrés, taille de l'écran) : pas de calcul à chaque seconde.
  var accueilVu = '';
  function tenirAccueil() {
    var g = document.querySelector('#view-home .home-left');
    if (!g || !isShown('view-home')) return;
    // Étiquettes « Tablette débranchée » / « Pas d'internet » en haut à droite : le texte d'accueil
    // (pas encore de photo) descend un peu pour ne jamais passer dessous.
    var etiquette = (wifiCard && !wifiCard.hasAttribute('hidden')) || (powerBanner && !powerBanner.hasAttribute('hidden'));
    if (document.body.classList.contains('etiquette-haut') !== !!etiquette) document.body.classList.toggle('etiquette-haut', !!etiquette);
    var sig = window.innerWidth + 'x' + window.innerHeight + '|' + document.body.className + '|' + g.textContent;
    for (var c = g.firstElementChild; c; c = c.nextElementSibling) sig += '|' + c.className + (c.hidden ? 'h' : '');
    var cartes = g.querySelectorAll('.weather, .essai-appel, .bday-banner, .home-actions > *');
    for (var k = 0; k < cartes.length; k++) sig += cartes[k].hidden ? 'h' : 'v';
    if (sig === accueilVu) return;
    accueilVu = sig;
    g.classList.remove('serre-1', 'serre-2');
    for (var niveau = 1; niveau <= 2 && accueilDeborde(g); niveau++) g.classList.add('serre-' + niveau);
  }
  function accueilDeborde(g) {
    // Une petite marge au bord de l'écran (1,5 % du petit côté) : un bouton collé au bord se touche mal.
    var cadre = g.getBoundingClientRect(), marge = Math.min(window.innerWidth, window.innerHeight) * 0.015;
    var haut = Math.max(marge, cadre.top), bas = Math.min(window.innerHeight - marge, cadre.bottom);
    for (var c = g.firstElementChild; c; c = c.nextElementSibling) {
      var r = c.getBoundingClientRect();
      if (!r.height) continue;
      if (r.top < haut - 1 || r.bottom > bas + 1) return true;
    }
    return false;
  }

  function whenLabel(ms) {
    if (!ms) return '';
    var d = new Date(ms);
    var now = new Date();
    // Veille au calendrier (pas « il y a 24 h » : le lendemain d'un changement d'heure, entre minuit et 1 h, 24 h plus
    // tôt tombait l'avant-veille).
    var yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    var hm = d.getHours() + 'h' + pad(d.getMinutes());
    if (d.toDateString() === now.toDateString()) return "aujourd'hui à " + hm;
    if (d.toDateString() === yesterday.toDateString()) return 'hier à ' + hm;
    return 'le ' + JOURS[d.getDay()] + ' ' + d.getDate() + ' ' + MOIS[d.getMonth()];
  }

  // « aujourd'hui », « hier » ou « mardi 6 octobre »
  function dayLabel(ms) {
    if (!ms) return '';
    var d = new Date(ms);
    var now = new Date();
    if (d.toDateString() === now.toDateString()) return "aujourd'hui";
    if (d.toDateString() === new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).toDateString()) return 'hier';
    // Plus court qu'une date : « il y a 3 jours », puis en semaines et en mois.
    var days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) -
      new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
    // Date dans le futur : l'horloge n'est pas encore à l'heure (démarrage sans réseau, date d'usine).
    // Pas de « il y a -568 jours » : rien plutôt qu'une durée fausse.
    if (days < 0) return '';
    if (days < 14) return 'il y a ' + days + ' jours';
    if (days < 60) return 'il y a ' + Math.floor(days / 7) + ' semaines';
    var months = Math.floor(days / 30);
    return months < 12 ? 'il y a ' + months + ' mois' : (months < 24 ? 'il y a 1 an' : 'il y a ' + Math.floor(months / 12) + ' ans');
  }

  // Taille du texte selon sa longueur : il tient toujours à l'écran sans faire défiler.
  // Abonnement suspendu, résilié ou absent (écrit par le serveur) : Papote est en pause.
  // Champ absent ou tablette hors ligne : rien ne change.
  // Le SOS marche toujours : un appui sur SOS lève la pause 30 min (SMS, appels par la carte SIM ou
  // par internet, et la famille qui rappelle). Tablette verrouillée : le SOS de l'écran verrouillé
  // seulement (afficherVerrou), sans lever le verrou.
  var pauseScreen = null;
  var pausedStatut = false;
  var SOS_LEVEE_MS = 30 * 60000;
  var sosJusqua = 0, sosLeveeTimer = null;
  // Ce que Mamie lit (audit « mauvais jours », 5/11) : jamais un mot d'argent ni « à régler » (impayé), et après un
  // arrêt voulu (déménagement, EHPAD, décès d'un conjoint qui payait…) pas de « tout reviendra ».
  var TEXTES_PAUSE = {
    pause: ['Papote se repose un moment', 'Votre famille le sait.<br>Les photos et les appels reviendront bientôt.'],
    arret: ['Papote s’arrête ici', 'Merci pour tous ces beaux moments.<br>Votre famille s’occupe de la suite.'],
  };
  var textePause = null;
  function setPaused(statut) {
    // 'garder' (verrou, levée du SOS) : le statut d'avant est gardé tel quel.
    if (statut !== 'garder') pausedStatut = statut === 'suspendu' || statut === 'resilie' || statut === 'aucun' ? statut : false;
    var paused = (!!pausedStatut && Date.now() >= sosJusqua) || perdue;
    window.papotePaused = paused; // lu par appels.js pour ne pas sonner (abonnement en pause, ou tablette verrouillée)
    if (!pauseScreen) {
      if (!paused) return;
      pauseScreen = document.createElement('div');
      pauseScreen.className = 'pause-screen';
      document.body.appendChild(pauseScreen);
    }
    var cle = pausedStatut === 'resilie' ? 'arret' : 'pause';
    if (textePause !== cle) {
      textePause = cle;
      pauseScreen.innerHTML = '<div class="pause-box"><p class="pause-title">' + TEXTES_PAUSE[cle][0] + '</p>' +
        '<p class="pause-text">' + TEXTES_PAUSE[cle][1] + '</p></div>';
      // Le SOS reste possible pendant la pause (audit F-a, 5/11).
      var sos = el2('button', 'big-btn pause-sos', '');
      sos.innerHTML = BOUEE + '<span>SOS</span>';
      on(sos, 'click', showSosCountdown);
      pauseScreen.firstChild.appendChild(sos);
      showSosButton();
    }
    pauseScreen.style.display = paused && !window.papoteSosEnCours ? 'flex' : 'none';
    if (paused) {
      overlayQueue = [];
      shownInOverlay = {}; // ils reviendront à la fin de la pause
      // La vidéo ou le vocal en cours s'arrête, la caméra et la voix aussi : la vidéo continuait PAR-DESSUS l'écran de
      // pause (le lecteur d'Android passe au-dessus de la page) et la caméra regardait encore (4e passe, 10/12).
      if (overlayPost || playing) { stopAudio(); arreterPhotosEnvoi(); unwatchSeen('overlay'); stopSpeaking(); }
      if (overlayPost) { envoyerCoeur(overlayPost); overlayPost = null; show($('overlay'), false); }
      if (alerting && !alerting.hidden) checkReminders(); // un rappel ouvert se cache tout de suite, pas à la minute suivante
      // La carte d'anniversaire ouverte se ferme sans être comptée vue : elle revient à la fin de la pause (3e passe, 10/12).
      if ($('bday-alert') && isShown('bday-alert')) { clearTimeout(bdayFin); bdayQueue = []; show($('bday-alert'), false); }
      showView('view-home');
    }
  }

  function leverPausePourSos(lever) {
    clearTimeout(sosLeveeTimer);
    sosJusqua = lever ? Date.now() + SOS_LEVEE_MS : 0;
    if (lever) {
      try { if (android() && android().sosDemarre) android().sosDemarre(); } catch (e) { }
      sosLeveeTimer = setTimeout(finLeveeSos, SOS_LEVEE_MS + 1000);
    }
    setPaused('garder');
  }
  function finLeveeSos() {
    // Encore en communication (ou écran d'appel ouvert) : la pause attendra la fin.
    if (gsm || (callScreen && !callScreen.hasAttribute('hidden')) || etatAppelsInternet()) {
      sosJusqua = Date.now() + 60000;
      sosLeveeTimer = setTimeout(finLeveeSos, 61000);
      return;
    }
    setPaused('garder');
  }

  // Tablette perdue ou volée : verrouillée à distance depuis le tableau de bord (ordre « verrouiller », Sync.java).
  // Un écran couvre tout, aucun toucher ne passe, pas d'appel ; les photos et données restent sur le serveur.
  // Réversible : l'ordre « deverrouiller » rend Papote tel quel.
  var perdue = false;
  var perdueScreen = null;
  function setPerdue(etat) {
    perdue = !!etat;
    if (!perdueScreen) {
      if (!perdue) return;
      perdueScreen = document.createElement('div');
      perdueScreen.className = 'pause-screen perdue-screen';
      perdueScreen.innerHTML = '<div class="pause-box"><p class="pause-title">Cette tablette est verrouillée</p>' +
        '<p class="pause-text">Elle appartient à une famille.<br>Merci de nous écrire : contact@mapapote.fr</p></div>';
      // Le SOS reste possible (Tanguy, 05/11) : verrouillée pour un impayé, Mamie a toujours la tablette.
      var sos = el2('button', 'big-btn sos-btn perdue-sos', '');
      sos.innerHTML = BOUEE +
        '<span>SOS</span>';
      on(sos, 'click', function (e) {
        e.stopPropagation();
        window.papoteSosEnCours = true;
        afficherVerrou();
        showSosCountdown();
      });
      perdueScreen.querySelector('.pause-box').appendChild(sos);
      on(perdueScreen, 'click', function (e) { e.stopPropagation(); });
      document.body.appendChild(perdueScreen);
    }
    afficherVerrou();
    setPaused('garder'); // ferme ce qui est ouvert et coupe les appels tant qu'elle est verrouillée
  }

  // Écran verrouillé (et écran de pause dessous), sauf pendant un SOS lancé depuis lui.
  function afficherVerrou() {
    var sosEnCours = window.papoteSosEnCours === true;
    if (perdueScreen) {
      perdueScreen.style.display = perdue && !sosEnCours ? 'flex' : 'none';
      var b = perdueScreen.querySelector('.perdue-sos');
      if (b) show(b, sosVisible());
    }
    if (pauseScreen) pauseScreen.style.display = ((!!pausedStatut && Date.now() >= sosJusqua) || perdue) && !sosEnCours ? 'flex' : 'none';
  }

  // Taille du texte choisie par la famille (normale, grande, très grande).
  var textScale = 1;
  function setTextSize(size) {
    // Taille du texte toujours normale (demande de Tanguy) : le réglage de la famille est ignoré,
    // les écrans sont dessinés pour cette taille.
    textScale = 1;
    document.documentElement.style.setProperty('--ts', String(textScale));
  }

  function sizeClass(text) {
    // Plus le texte est agrandi, plus vite on passe à la taille au-dessous pour qu'il tienne.
    var n = (text || '').length * textScale * textScale;
    return n <= 50 ? 'size-l' : n <= 110 ? 'size-m' : n <= 180 ? 'size-s' : 'size-xs';
  }

  // ---------- Météo ----------

  function sun(cx, cy, r) {
    var rays = '';
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4;
      rays += '<line x1="' + (cx + Math.cos(a) * (r + 4)) + '" y1="' + (cy + Math.sin(a) * (r + 4)) +
        '" x2="' + (cx + Math.cos(a) * (r + 9)) + '" y2="' + (cy + Math.sin(a) * (r + 9)) + '"/>';
    }
    return '<g stroke="#f59e0b" stroke-width="3.5" stroke-linecap="round">' + rays + '</g>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="#fbbf24"/>';
  }
  var CLOUD = '<path fill="#a9bdd4" stroke="#64748b" stroke-width="2.5" d="M20 58h40a12 12 0 0 0 0-24 18 18 0 0 0-34-4A13 13 0 0 0 20 58z"/>';
  var MOON = '<path fill="#fde68a" d="M44 10a24 24 0 1 0 22 33A20 20 0 0 1 44 10z"/>';
  var DROPS = '<g stroke="#3b82f6" stroke-width="4" stroke-linecap="round"><line x1="28" y1="64" x2="24" y2="74"/><line x1="42" y1="64" x2="38" y2="74"/><line x1="56" y1="64" x2="52" y2="74"/></g>';
  var SNOW = '<g fill="#93c5fd"><circle cx="26" cy="68" r="3.5"/><circle cx="40" cy="72" r="3.5"/><circle cx="54" cy="68" r="3.5"/></g>';
  var BOLT = '<path fill="#facc15" d="M42 56 32 72h9l-4 10 14-18h-9l4-8z"/>';
  var FOG = '<g stroke="#94a3b8" stroke-width="4" stroke-linecap="round"><line x1="12" y1="40" x2="68" y2="40"/><line x1="18" y1="52" x2="62" y2="52"/><line x1="12" y1="64" x2="68" y2="64"/></g>';

  var WEATHER = {
    0: ['clear', 'Grand soleil'], 1: ['partly', 'Plutôt ensoleillé'], 2: ['partly', 'Quelques nuages'],
    3: ['cloudy', 'Couvert'], 45: ['fog', 'Brouillard'], 48: ['fog', 'Brouillard givrant'],
    51: ['rain', 'Bruine'], 53: ['rain', 'Bruine'], 55: ['rain', 'Forte bruine'], 56: ['rain', 'Bruine verglaçante'],
    57: ['rain', 'Bruine verglaçante'], 61: ['rain', 'Petite pluie'], 63: ['rain', 'Pluie'], 65: ['rain', 'Forte pluie'],
    66: ['rain', 'Pluie verglaçante'], 67: ['rain', 'Pluie verglaçante'], 68: ['snow', 'Pluie et neige'], 71: ['snow', 'Un peu de neige'],
    73: ['snow', 'Neige'], 75: ['snow', 'Forte neige'], 77: ['snow', 'Neige'], 80: ['rain', 'Averses'],
    81: ['rain', 'Averses'], 82: ['storm', 'Fortes averses'], 85: ['snow', 'Averses de neige'],
    86: ['snow', 'Averses de neige'], 95: ['storm', 'Orage'], 96: ['storm', 'Orage'], 99: ['storm', 'Orage']
  };

  function weatherSvg(kind, isDay) {
    var body = {
      clear: isDay ? sun(40, 40, 15) : MOON,
      partly: (isDay ? sun(30, 28, 11) : '<g transform="translate(-8,-8) scale(.8)">' + MOON + '</g>') + CLOUD,
      cloudy: CLOUD, fog: FOG, rain: CLOUD + DROPS, snow: CLOUD + SNOW, storm: CLOUD + BOLT
    }[kind] || CLOUD;
    return '<svg viewBox="0 0 80 80">' + body + '</svg>';
  }

  var weatherReady = false;
  var villesAttendues = null, nRecherche = 0; // recherche de sa ville en cours (écran Météo de « Loisirs »)
  // { n, villes } ; villes absent : internet n'a pas répondu.
  function onVilles(r) {
    var a = villesAttendues;
    if (!a || !r || r.n !== a.n) return;
    villesAttendues = null;
    a.recu(r.villes || null);
  }
  var meteoRecue = null; // gardée pour l'écran Météo de « Loisirs »
  var villeLue = null; // sa ville, demandée une fois à Android, puis de nouveau quand la météo change
  function maVille() {
    if (villeLue === null) villeLue = android() && android().meteoVille && android().meteoVille() || '';
    return villeLue;
  }
  function onWeather(data) {
    try {
      var now = WEATHER[data.current.weather_code] || ['cloudy', ''];
      var isDay = data.current.is_day;
      // Un seul mot à côté de la température : il tient dans la colonne de l'accueil (Tanguy, 26/10).
      var COURT = { clear: 'Soleil', partly: 'Éclaircies', cloudy: 'Couvert', fog: 'Brouillard', rain: 'Pluie', snow: 'Neige', storm: 'Orage' };
      var label = COURT[now[0]] || now[1];
      if (!isDay && now[0] === 'clear') label = 'Dégagé';
      $('weather-icon').innerHTML = weatherSvg(now[0], isDay);
      $('weather-temp').textContent = Math.round(data.current.temperature_2m) + '°';
      var tomorrow = WEATHER[data.daily.weather_code[1]] || ['cloudy', ''];
      $('weather-label').innerHTML = '';
      $('weather-label').appendChild(document.createTextNode(label));
      var small = document.createElement('small');
      small.textContent = 'Demain : ' + tomorrow[1].toLowerCase() + ', ' + Math.round(data.daily.temperature_2m_max[1]) + '°';
      $('weather-label').appendChild(small);
      weatherReady = true;
      meteoRecue = data;
      villeLue = null;
      if (window.PapoteJeux && isShown('view-jeux')) window.PapoteJeux.meteoChangee();
      bootPret('meteo');
      show($('weather'), options.meteo !== false);
      ajusterMeteo();
    } catch (e) { /* données incomplètes : on garde l'affichage précédent */ }
  }

  // ---------- Accueil : cadre photo et compteurs ----------

  // « Nuageux », « Ensoleillé »… à côté de la température seulement si la ligne tient dans la colonne
  // (Tanguy, 26/10) ; sinon l'icône et la température seules.
  function ajusterMeteo() {
    var w = $('weather'), l = $('weather-label');
    if (!w || !l) return;
    l.style.display = '';
    var col = w.parentNode;
    if (w.scrollWidth > w.clientWidth + 1 || (col && col.scrollWidth > col.clientWidth + 1)) l.style.display = 'none';
  }
  on(window, 'resize', ajusterMeteo);

  function renderFrame() {
    // Un rendez-vous dans moins d'une heure passe avant les photos.
    var rdv = upcomingRdv();
    showRdv(rdv);
    // Rendez-vous en grand : pas de « Julie, aujourd'hui » de la photo en dessous (T17).
    if (rdv) { cadreAffiche = null; show($('frame-caption'), false); bootPret('photo'); return; }
    var has = photos.length > 0;
    // Au démarrage, avant que la tablette ait relu ses envois : rien (pas le QR « Envoyez une photo »
    // une seconde, juste avant que la photo arrive).
    if (!hasData) { cadreAffiche = null; show($('frame-img'), false); show($('frame-caption'), false); show($('frame-empty'), false); return; }
    show($('frame-img'), has);
    if (frameBack) show(frameBack, has);
    show($('frame-caption'), has);
    show($('frame-empty'), !has);
    if (!has) { cadreAffiche = null; renderInvite(); bootPret('photo'); return; }
    frameIndex = frameIndex % photos.length;
    var p = photos[frameIndex];
    crossfadeFrame(p, function () {
      setCaption(p);
      cadreAffiche = p;
      guetterVu(p, 'accueil');
    });
  }
  var cadreAffiche = null; // la photo du cadre de l'accueil, une fois apparue

  // Changement de photo de l'accueil en fondu enchaîné : la nouvelle photo est chargée à part,
  // puis apparaît doucement par-dessus l'ancienne, la légende en fondu. Plus de zoom lent (Tanguy, 17/11) :
  // relancé toutes les 12 s, il redessinait l'écran 60 fois par seconde toute la journée (2 cœurs sur T-003).
  var frameBack = null;
  var frameShown = '';
  function crossfadeFrame(p, done) {
    var front = $('frame-img');
    if (!frameBack) {
      frameBack = front.cloneNode(false);
      frameBack.id = 'frame-img-b';
      frameBack.removeAttribute('data-url');
      front.parentNode.insertBefore(frameBack, front.nextSibling);
    }
    if (frameShown === p.image) { done(); return; }
    var first = !frameShown;
    frameShown = p.image;
    var probe = new Image();
    probe.onload = probe.onerror = function () {
      bootPret('photo');
      if (frameShown !== p.image) return;
      // La couche du dessous reçoit la nouvelle photo, transparente, passe au-dessus et apparaît.
      var top = front.style.zIndex === '2' ? front : frameBack;
      var next = top === front ? frameBack : front;
      next.style.transition = 'none';
      next.style.opacity = first ? '1' : '0';
      next.style.transform = '';
      setPicture(next, p.image);
      next.style.zIndex = '2';
      top.style.zIndex = '1';
      var cap = $('frame-caption');
      cap.style.transition = 'opacity .5s';
      cap.style.opacity = '0';
      setTimeout(function () {
        next.style.transition = 'opacity 1.4s ease';
        next.style.opacity = '1';
        done();
        cap.style.opacity = '1';
      }, first ? 0 : 60);
    };
    probe.src = p.image;
  }

  function setCaption(p) {
    var quand = dayLabel(p.createdAt);
    signWithFace($('frame-caption'), p, p.authorName + (quand ? ', ' + quand.replace(/ /g, ' ') : ''));
    var cap = $('frame-caption');
    cap.classList.toggle('court', cap.textContent.length <= 24);
  }

  // Sans photo : un QR code pour que la famille rejoigne Papote depuis son téléphone.
  var familyCode = '';
  var familyName = '';
  var inviteFor = null;
  function renderInvite() {
    var code = familyCode.replace(/-/g, '');
    if (!code || inviteFor === code || !android() || !android().qrCode) return;
    var qr = android().qrCode('https://app.mapapote.fr/?code=' + code);
    if (!qr) return;
    inviteFor = code;
    var el = $('frame-empty');
    el.innerHTML = '';
    var box = document.createElement('div');
    box.className = 'invite';
    var img = document.createElement('img');
    img.className = 'invite-qr';
    img.setAttribute('src', qr);
    img.setAttribute('alt', '');
    var titre = document.createElement('p');
    titre.className = 'invite-titre';
    titre.textContent = 'Les photos de la famille arriveront ici.';
    var text = document.createElement('p');
    text.textContent = 'Pour rejoindre la famille, scannez ce code avec votre téléphone.';
    box.appendChild(titre);
    box.appendChild(img);
    box.appendChild(text);
    el.appendChild(box);
  }

  // Fond flouté : la photo est réduite à quelques pixels puis agrandie (le flou CSS
  // n'existe pas sur Android 4.4).
  function tinyCopy(url, done) {
    var img = new Image();
    img.onload = function () {
      try {
        var c = document.createElement('canvas');
        c.width = 24;
        c.height = Math.max(1, Math.round(24 * img.height / img.width));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        done('url("' + c.toDataURL('image/jpeg', 0.8) + '")');
      } catch (e) { done('none'); }
    };
    img.onerror = function () { done('none'); };
    img.src = url;
  }
  var backdropSrc = null;
  function setBackdrops() {
    var url = photos.length ? photos[0].image : '';
    if (url === backdropSrc) return;
    backdropSrc = url;
    var apply = function (bg) {
      var els = document.querySelectorAll('.ov-backdrop');
      for (var i = 0; i < els.length; i++) els[i].style.backgroundImage = bg;
    };
    if (!url) { apply('none'); return; }
    tinyCopy(url, apply);
  }

  // Photo posée en fond de l'image : le navigateur d'Android 4.4 ignore object-fit et
  // écraserait la photo ; background-size (cover / contain) garde ses proportions.
  var BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  function setPicture(img, url) {
    if (img.getAttribute('data-url') === url) return;
    img.setAttribute('data-url', url);
    img.setAttribute('src', BLANK);
    img.style.backgroundImage = 'url("' + url + '")';
  }

  function setBadge(id, n) {
    show($(id), n > 0);
    $(id).textContent = n > 9 ? '9+' : String(n);
  }

  function renderBadges() { /* plus de bouton Photos : la photo de droite ouvre les photos */ }

  // ---------- Photos ----------

  // index : celui de la photo du cadre de l'accueil (liste « photos », sans les vidéos).
  function openPhotos(index) {
    if (!slides.length) return;
    photoIndex = Math.max(0, slides.indexOf(photos[index]));
    diapoTouchee = true;
    renderPhoto();
    showView('view-photos');
    wakeArrows();
  }

  // Mode cadre photo : sans toucher l'écran, les flèches et « Accueil » s'effacent au bout de
  // 4 s (demande de Tanguy, 21/10) ; ils reviennent au premier toucher.
  var calmTimer = null;
  function wakeArrows() {
    $('view-photos').className = 'view photos';
    clearTimeout(calmTimer);
    calmTimer = setTimeout(function () { $('view-photos').className = 'view photos calm'; }, CALM_MS);
  }

  function renderPhoto() {
    var p = slides[photoIndex];
    if (!p) return;
    stopSlideVideo();
    // Fondu : deux calques qui alternent. L'ancienne photo reste telle quelle dessous
    // pendant que la nouvelle apparaît par-dessus.
    var opening = !isShown('view-photos');
    var cur = $(frontSlide), next = $(frontSlide === 'slide-a' ? 'slide-b' : 'slide-a');
    frontSlide = next.id;
    if (opening) cur.style.opacity = '0';
    cur.style.zIndex = '1';
    next.style.zIndex = '2';
    next.className = 'slide instant';
    next.style.opacity = '0';
    next.offsetWidth; // applique l'opacité 0 sans transition
    next.className = 'slide' + (p.image ? '' : ' slide-video');
    var token = ++fadeToken;
    if (p.image) {
      setPicture(next.querySelector('img'), p.image);
      // En largeur : la photo remplit l'écran ; en hauteur : un peu agrandie (Tanguy, 26/10).
      var sens = new Image();
      sens.onload = function () {
        if (token !== fadeToken || !sens.naturalWidth) return;
        next.className = 'slide ' + (sens.naturalHeight > sens.naturalWidth ? 'portrait' : 'paysage');
      };
      sens.src = p.image;
      tinyCopy(p.image, function (bg) {
        if (token !== fadeToken) return;
        next.querySelector('.photo-bg').style.backgroundImage = bg;
        next.style.opacity = '1';
      });
    } else {
      // Vidéo déjà reçue : elle se lance toute seule dans le diaporama, flèches et Accueil gardés.
      // Elle n'apparaît (en fondu) qu'à sa première image : pas d'écran noir pendant le chargement.
      setPicture(next.querySelector('img'), BLANK);
      next.querySelector('.photo-bg').style.backgroundImage = 'none';
      playSlideVideo(next, p, token);
    }
    preloadNext();
    var quand = dayLabel(p.createdAt);
    signWithFace($('photo-who'), p, p.authorName + (quand ? ', ' + quand : ''));
    // La légende du proche seule, pour chaque photo d'un envoi de plusieurs (plus de « Photo 1 sur 3 »
    // à sa place quand il n'a rien écrit : Tanguy, 29/10).
    var caption = legende(p.text);
    $('photo-text').textContent = caption;
    show($('photo-text'), !!caption);
    var qui = $('photo-who').textContent;
    $('photo-who').parentNode.classList.toggle('court', qui.length <= 24 && caption.length <= 40);
    // En boucle : les flèches marchent toujours (sauf s'il n'y a qu'une photo).
    if (slides.length < 2) { $('photo-prev').setAttribute('disabled', ''); $('photo-next').setAttribute('disabled', ''); }
    else { $('photo-prev').removeAttribute('disabled'); $('photo-next').removeAttribute('disabled'); }
    // Elle a touché (la photo de l'accueil, une flèche) : elle est là, « vu ». Défilement tout seul : elle est peut-être
    // partie, la caméra regarde pendant cette photo (Tanguy, 20/12).
    if (diapoTouchee) markSeen(p); else guetterVu(p, 'diaporama');
    diapoTouchee = false;
    restartSlides();
    // Arrivée à l'avant-dernière photo chargée : on en demande 5 de plus.
    if (photoIndex >= slides.length - 2 && android() && android().morePhotos && askedMoreAt !== slides.length) {
      askedMoreAt = slides.length;
      android().morePhotos();
    }
  }
  var askedMoreAt = -1;
  var diapoTouchee = false; // le prochain renderPhoto vient d'un toucher de Mamie

  // Comme un cadre photo : sans toucher l'écran, on passe à la suivante toutes les 10 s,
  // et après la plus ancienne on revient à la plus récente.
  var slideTimer = null;
  var fadeToken = 0;
  var frontSlide = 'slide-a';
  function restartSlides() {
    clearTimeout(slideTimer);
    slideTimer = setTimeout(function () {
      if (!isShown('view-photos') || slides.length < 2) return;
      if (slides[photoIndex] && !slides[photoIndex].image) return; // la vidéo passe au suivant à sa fin
      photoIndex = (photoIndex + 1) % slides.length;
      renderPhoto();
    }, slideMs());
  }

  // ---------- Vidéos dans le diaporama ----------
  // Les vidéos déjà reçues reviennent dans le diaporama (pas dans le cadre de l'accueil) : jouées dans
  // la page, sous les flèches et le bouton Accueil, qui restent utilisables. À la fin, la suivante.
  // Fond : l'image de la vidéo floutée, comme pour les photos (pas un écran noir).
  function slideVideo(slide) {
    var v = slide.querySelector('video');
    if (!v) {
      v = document.createElement('video');
      v.className = 'slide-vid';
      v.setAttribute('playsinline', '');
      v.setAttribute('preload', 'auto');
      slide.insertBefore(v, slide.querySelector('img'));
    }
    return v;
  }

  function playSlideVideo(slide, p, token) {
    var v = slideVideo(slide);
    var bgDone = false;
    var next = function () {
      if (token !== fadeToken || !isShown('view-photos')) return;
      // La fin d'une vidéo n'est pas un toucher : avant (reste de 0f2d950), resetIdle() ici relançait les
      // 5 min à chaque vidéo, et un diaporama avec des vidéos ne revenait jamais seul à l'accueil
      // (relevé de l'essai d'endurance, 13/11).
      if (slides.length > 1) { photoIndex = (photoIndex + 1) % slides.length; renderPhoto(); }
      else { v.currentTime = 0; v.play().catch(function () { }); }
    };
    v.onended = next;
    var shown = false;
    var reveal = function () { if (!shown && token === fadeToken) { shown = true; slide.style.opacity = '1'; } };
    v.onplaying = reveal;
    // Comme les photos : vidéo en largeur sur tout l'écran, vidéo en hauteur un peu agrandie.
    // onloadedmetadata (et pas addEventListener) : l'élément <video> du calque est réutilisé à chaque
    // vidéo du diaporama ; un écouteur ajouté à chaque passage s'accumulait (audit endurance du 05/11).
    v.onloadedmetadata = function () {
      var portrait = v.videoHeight > v.videoWidth;
      v.classList.toggle('portrait', portrait);
      v.classList.toggle('paysage', !portrait);
    };
    setTimeout(reveal, 3000); // au pire, au bout de 3 s
    v.onerror = function () { reveal(); clearTimeout(slideTimer); slideTimer = setTimeout(next, slideMs()); }; // vidéo illisible : on passe
    v.onloadeddata = function () {
      if (bgDone || token !== fadeToken) return;
      bgDone = true;
      try {
        var c = document.createElement('canvas');
        c.width = 24;
        c.height = Math.max(1, Math.round(24 * v.videoHeight / (v.videoWidth || 1)));
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        slide.querySelector('.photo-bg').style.backgroundImage = 'url("' + c.toDataURL('image/jpeg', 0.8) + '")';
      } catch (e) { }
    };
    v.setAttribute('src', p.video);
    renforcer(v, p.video, VIDEO_GAIN);
    v.style.display = '';
    v.__couverte = false;
    // Mise en pause par une fenêtre arrivée pendant le chargement (ou arrêtée depuis) : ce n'est pas une vidéo illisible.
    v.play().catch(function () { if (token === fadeToken && !v.__couverte && v.onerror) v.onerror(); });
  }

  // La photo suivante est décodée d'avance (et son fond flou préparé) : pas d'à-coup au passage.
  var preloaded = {};
  function preloadNext() {
    var n = slides[(photoIndex + 1) % slides.length];
    if (!n || !n.image || preloaded[n.image]) return;
    preloaded[n.image] = true;
    var img = new Image();
    img.src = n.image;
    tinyCopy(n.image, function () { });
  }

  // Une autre photo, l'accueil ou un appel : la vidéo du diaporama s'arrête.
  function stopSlideVideo() {
    var vs = document.querySelectorAll('#view-photos video.slide-vid');
    for (var i = 0; i < vs.length; i++) {
      vs[i].onended = vs[i].onerror = vs[i].onloadeddata = vs[i].onplaying = vs[i].onloadedmetadata = null;
      try { vs[i].pause(); } catch (e) { }
      vs[i].removeAttribute('src');
      vs[i].style.display = 'none';
      vs[i].__couverte = false;
    }
  }

  // Une vidéo du diaporama continuait sous un envoi, un rappel ou la carte d'anniversaire : son son passait sous la voix
  // du rappel (journée de Mamie rejouée, 3e passe, 10/12). Elle se met en pause tant qu'une fenêtre la couvre, et
  // reprend où elle en était quand le diaporama revient.
  // Le lecteur regardé est celui du calque du dessus : les deux calques ont chacun le leur, et le premier de la page
  // (vidé) cachait celui qui jouait, une fois sur deux (Tanguy, 11/12 : « avec l'envoi d'une photo c'était un peu bugué »).
  // Un appel, lui, arrête la vidéo (suivreAppel) : quand il finit et que le diaporama est toujours là, sur cette vidéo,
  // elle est relancée. Avant, rien ne la relançait ni ne passait à la suivante : cadre crème vide, la légende seule,
  // jusqu'au retour à l'accueil (Tanguy, 11/12, photo de la tablette).
  function couvrirVideoDiaporama() {
    var couverte = fenetreOuverte() || asleep || !isShown('view-photos');
    var p = slides[photoIndex];
    var v = $(frontSlide).querySelector('video.slide-vid');
    if (!v || v.style.display === 'none' || !v.getAttribute('src')) {
      if (!couverte && p && !p.image && p.video) renderPhoto();
      return;
    }
    if (couverte && !v.paused) { v.__couverte = true; try { v.pause(); } catch (e) { } }
    else if (!couverte && v.__couverte) { v.__couverte = false; v.play().catch(function () { }); }
  }

  // La plus récente est à l'index 0 : la flèche de droite (« suivante ») va vers les plus anciennes, comme le défilement seul.
  // Diaporama en boucle : après la plus ancienne, on revient à la plus récente, et inversement.
  function olderPhoto() { if (slides.length > 1) { photoIndex = (photoIndex + 1) % slides.length; diapoTouchee = true; renderPhoto(); } }
  function newerPhoto() { if (slides.length > 1) { photoIndex = (photoIndex - 1 + slides.length) % slides.length; diapoTouchee = true; renderPhoto(); } }

  // ---------- Vu ----------

  function markSeen(p) {
    if (p.seen) return;
    noterVu(p);
    if (android()) android().markSeen(p.id);
  }
  function noterVu(p) {
    p.seen = true;
    // Envoi de plusieurs photos : chaque photo est une copie dans le diaporama, toutes passent « vues » ensemble
    // (sinon la caméra guetterait encore les autres photos d'un envoi déjà vu).
    var listes = [posts, photos, slides];
    for (var l = 0; l < listes.length; l++) for (var i = 0; i < listes[l].length; i++) if (listes[l][i].id === p.id) listes[l][i].seen = true;
  }

  // ---------- Le cœur de Mamie (idée de Tanguy, 15/12) ----------
  // Un rond à côté de « OK », sur une photo, une vidéo ou un message en grand (messages : Tanguy, 27/12). Touché : il se remplit et la signature devient
  // « ♥ pour Julie ». Touché encore : enlevé. Rien ne part tant que l'envoi est à l'écran, donc un cœur mis par erreur
  // s'enlève sans que personne l'ait reçu ; il part quand l'envoi quitte l'écran (OK, fermeture seule, appel, nuit…),
  // avec « vu » dans la même écriture (Sync.markSeen). Un seul cœur par envoi ; parti, il reste plein.
  var COEUR_DOUBLE_MS = 1000; // une main qui tremble touche deux fois : le deuxième toucher n'enlève pas le cœur
  var coeurs = {}; // id -> true : mis, pas encore parti
  var coeurTouche = 0;
  // Photo ou vidéo : signée sous la légende (« — Julie »), comme un mot écrit à la main.
  // Message : quand il est arrivé, discret, à côté du prénom (« aujourd'hui à 15h40 »).
  function signer(p) {
    var de = $('overlay-from');
    de.textContent = '— ' + (p.authorName || '');
    if (p.image || p.type === 'video' || !p.createdAt) return;
    var quand = document.createElement('span');
    quand.className = 'sign-quand';
    quand.textContent = sentLabel(p.createdAt);
    de.appendChild(quand);
  }
  function coeurPossible(p) {
    return !!p && (p.type === 'photo' || p.type === 'video' || p.type === 'message') && !!android() && !!android().sendHeart;
  }
  function coeurMis(p) { return !!p && (!!coeurs[p.id] || p.hearts > 0); }
  // Le rond et la signature, selon l'envoi affiché. Plusieurs photos : le cœur vient avec « OK », une fois toutes vues.
  function majCoeur() {
    var p = overlayPost, b = $('overlay-coeur');
    var mis = coeurMis(p);
    show(b, coeurPossible(p) && !(overlayPhotos && overlayPhotos.nbVues < overlayPhotos.liste.length));
    b.classList.toggle('mis', mis);
    b.setAttribute('aria-pressed', mis ? 'true' : 'false');
    if (!coeurPossible(p)) return;
    var de = $('overlay-from');
    de.style.fontSize = '';
    de.style.height = '';
    de.classList.remove('coeur');
    signer(p);
    if (!mis) return;
    var place = de.offsetHeight;
    de.classList.add('coeur');
    de.innerHTML = ICONS.heart;
    var pour = document.createTextNode(' pour ' + (p.authorName || ''));
    de.appendChild(pour);
    // Prénom long : même taille que la signature ; si la ligne prend plus de place, sans « pour » (« ♥ Marie-Christine »).
    if (de.offsetHeight > place) pour.nodeValue = '\u00a0' + (p.authorName || '');
    de.style.height = place + 'px'; // même place : le mot au-dessus ne bouge pas
  }
  function toucherCoeur() {
    var p = overlayPost, b = $('overlay-coeur');
    if (!coeurPossible(p) || tropTot('overlay', b)) return;
    var now = Date.now(), double = now - coeurTouche < COEUR_DOUBLE_MS && now >= coeurTouche;
    if (!double) {
      coeurTouche = now;
      if (coeurs[p.id]) delete coeurs[p.id];
      else if (!(p.hearts > 0)) coeurs[p.id] = true;
      majCoeur();
    }
    // Un toucher se voit toujours, même s'il ne change rien (deuxième toucher, cœur déjà parti).
    b.classList.remove('bat'); void b.offsetWidth; b.classList.add('bat');
    if (!double && coeurMis(p)) envolerCoeurs(b);
  }
  // Cinq petits cœurs montent du rond, une fois, puis disparaissent.
  function envolerCoeurs(b) {
    var vol = document.createElement('span');
    vol.className = 'coeur-vol';
    vol.innerHTML = ICONS.heart + ICONS.heart + ICONS.heart + ICONS.heart + ICONS.heart;
    b.appendChild(vol);
    setTimeout(function () { if (vol.parentNode) vol.parentNode.removeChild(vol); }, 1800);
  }
  // L'envoi quitte l'écran : son cœur part, une seule fois.
  function envoyerCoeur(p) {
    if (!p || !coeurs[p.id]) return;
    delete coeurs[p.id];
    noterVu(p);
    p.hearts = 1;
    for (var i = 0; i < posts.length; i++) if (posts[i].id === p.id) posts[i].hearts = 1;
    if (android() && android().sendHeart) android().sendHeart(p.id);
  }

  // ---------- « Vu » pendant le diaporama (Tanguy, 16/12 et 19/12) ----------
  // Une photo (ou une vidéo) jamais vue qui passe sur l'accueil (le cadre photo, les deux accueils) ou dans le diaporama qui défile
  // tout seul : la caméra regarde pendant qu'elle est à l'écran, et seulement pour elle. Visage vu (même règle que
  // pour un envoi en grand : bien en face 1,2 s) = l'envoi est « vu », et son auteur reçoit « Mamie a vu… ».
  // Jamais la nuit, ni sous un envoi, un rappel, un appel ou une fenêtre ; jamais une photo qui attend encore son tour
  // en grand (elle sera montrée en grand d'abord). Une photo déjà vue n'allume jamais la caméra.
  var guet = null; // { p, ou: 'accueil' | 'diaporama', stop }
  function attendSonTour(p) {
    if (overlayPost && overlayPost.id === p.id) return true;
    for (var i = 0; i < overlayQueue.length; i++) if (overlayQueue[i].id === p.id) return true;
    return false;
  }
  function memePhoto(a, b) { return !!a && !!b && a.id === b.id && (a.image || null) === (b.image || null); }
  // La photo guettée est-elle encore à l'écran, sans rien par-dessus ?
  function photoALEcran(g) {
    if (!g || g.p.seen || asleep || overlayPost || envoiAttend() || window.papotePaused) return false;
    if (g.ou === 'accueil') return isShown('view-home') && memePhoto(cadreAffiche, g.p);
    return isShown('view-photos') && memePhoto(slides[photoIndex], g.p);
  }
  function arreterGuet() {
    var g = guet;
    guet = null;
    if (g && typeof g.stop === 'function') { try { g.stop(); } catch (e) { } }
  }
  function guetterVu(p, ou) {
    if (guet && memePhoto(guet.p, p) && guet.ou === ou) return; // déjà guettée
    arreterGuet();
    if (!p || p.seen || !(p.image || p.video) || attendSonTour(p) || typeof window.papoteWatchPresence !== 'function') return;
    var g = { p: p, ou: ou, stop: null };
    if (!photoALEcran(g)) return;
    guet = g;
    try {
      g.stop = window.papoteWatchPresence(function () {
        if (guet !== g) return;
        var encore = photoALEcran(g);
        arreterGuet();
        if (encore) markSeen(g.p);
      });
    } catch (e) { guet = null; }
  }
  // ---------- Après un appel ou un envoi vu : les photos pas vues d'abord (ap08, Tanguy 17/12 et 21/12) ----------
  // Mamie vient de parler à un proche ou de regarder un envoi : elle est devant la tablette. L'accueil montre d'abord
  // les photos qu'elle n'a pas encore vues, la plus récente d'abord (au plus NON_VUES_MAX, une par envoi). Chacune reste
  // jusqu'à ce que son visage soit vu (puis encore NON_VUES_APRES_VU, pour la regarder), NON_VUES_MS au plus sans visage ; la caméra
  // ne regarde que pendant ces photos (guetterVu). Ensuite l'accueil reprend son défilement habituel (12 s).
  var NON_VUES_MAX = 5;
  var NON_VUES_MS = 20000;
  var NON_VUES_APRES_VU = 5000;
  var nonVues = null; // { file: [photos], debut, vueLe }
  function nonVuesEnPremier() {
    if (asleep || window.papotePaused) return;
    var file = [], ids = {};
    for (var i = 0; i < photos.length && file.length < NON_VUES_MAX; i++) {
      var p = photos[i];
      if (p.seen || ids[p.id] || attendSonTour(p)) continue;
      ids[p.id] = true;
      file.push(p);
    }
    if (!file.length) return;
    nonVues = { file: file, debut: 0 };
    montrerNonVue();
  }
  function montrerNonVue() {
    while (nonVues && nonVues.file.length) {
      var voulu = nonVues.file[0], idx = -1;
      for (var i = 0; i < photos.length && idx < 0; i++) if (memePhoto(photos[i], voulu)) idx = i;
      if (idx < 0 || photos[idx].seen) { nonVues.file.shift(); continue; } // effacée ou vue entre-temps
      frameIndex = idx;
      nonVues.debut = Date.now();
      nonVues.vueLe = 0;
      renderFrame();
      return;
    }
    nonVues = null;
  }
  // Chaque seconde (tick). Tant que l'accueil est caché (rappel, envoi, diaporama…), le temps de la photo repart de zéro.
  function suivreNonVues() {
    if (!nonVues) return;
    if (asleep || window.papotePaused) { nonVues = null; return; }
    var now = Date.now();
    if (!isShown('view-home') || overlayPost || envoiAttend()) { nonVues.debut = now; nonVues.vueLe = 0; return; }
    var p = photos[frameIndex];
    if (!p || !memePhoto(p, nonVues.file[0])) { montrerNonVue(); return; } // la liste a bougé : on la retrouve
    if (p.seen && !nonVues.vueLe) nonVues.vueLe = now;
    if (nonVues.vueLe ? now - nonVues.vueLe >= NON_VUES_APRES_VU : now - nonVues.debut >= NON_VUES_MS) { nonVues.file.shift(); montrerNonVue(); }
  }

  // Chaque seconde (tick) : la photo est partie (suivante, Accueil, envoi, appel, nuit…) : la caméra s'éteint. Et une
  // photo jamais vue qui revient à l'écran sans changer (fin d'un rappel, d'un appel, de la nuit, retour à l'accueil) :
  // la caméra reprend pour elle.
  function suivreGuet() {
    if (guet && !photoALEcran(guet)) arreterGuet();
    if (guet) return;
    if (isShown('view-home') && cadreAffiche && !cadreAffiche.seen) guetterVu(cadreAffiche, 'accueil');
    else if (isShown('view-photos') && slides[photoIndex] && !slides[photoIndex].seen) guetterVu(slides[photoIndex], 'diaporama');
  }


  // ---------- Messages vocaux ----------

  var playing = null; // { post, onEnd }

  function formatDuration(s) {
    return Math.floor(s / 60) + ':' + pad(s % 60);
  }

  function playVoice(p, onEnd) {
    stopAudio();
    playing = { post: p, onEnd: onEnd, depuis: Date.now() };
    if (p.video) {
      var a = android();
      var ratio = parseFloat($('overlay').style.getPropertyValue('--photo-ratio')) || 0;
      if (a && a.playVideoAt && ratio) {
        if (ratio < 1) {
          // En hauteur : elle joue dans son cadre, le mot reste à côté.
          // Vidéo très haute (9/16) : son cadre est élargi (tablette.css, .tres-haut) et elle le remplit, le haut et le
          // bas coupés. Le lecteur d'Android ne sait pas couper : on lui donne une place plus haute que le cadre, qui
          // dépasse de l'écran en haut et en bas (le cadre prend alors toute la hauteur de l'écran), comme une vidéo
          // en largeur dépasse sur les côtés.
          var r = $('overlay-img').getBoundingClientRect();
          var haut = Math.max(r.height, r.width / ratio);
          playing.cadre = true; // la page reste visible
          a.playVideoAt(p.video, r.left, r.top + (r.height - haut) / 2, r.width, haut, false);
        } else {
          // En largeur : toute la hauteur de l'écran, centrée (les côtés qui dépassent sont coupés).
          var hh = window.innerHeight, ww = hh * ratio;
          document.body.classList.add('video-playing');
          a.playVideoAt(p.video, (window.innerWidth - ww) / 2, 0, ww, hh, true);
        }
      } else if (a && a.playVideo) {
        document.body.classList.add('video-playing');
        a.playVideo(p.video);
      }
    } else if (android() && android().playVoice) {
      android().playVoice(p.audio);
      // Lecteur d'Android qui ne répond jamais (fichier illisible, lecteur bloqué) : « Écoute… » ne reste pas coincé
      // sans bouton OK. Après la durée du vocal et 30 s de marge (1 min 30 sans durée), la lecture est dite finie
      // (journée de Mamie rejouée, 10/12 : 10 minutes bloquée sur « Écoute… », aucun toucher n'y faisait rien).
      var lecture = playing;
      clearTimeout(lectureGarde);
      lectureGarde = setTimeout(function () {
        if (playing !== lecture) return;
        noteGardeFou('vocal sans fin de lecture d\'Android', false);
        stopAudio();
        if (lecture.onEnd) lecture.onEnd();
      }, ((p.duration > 0 ? p.duration : 60) + 30) * 1000);
    } else {
      $('player').setAttribute('src', p.audio);
      $('player').play();
    }
    markSeen(p);
  }

  var lectureGarde = null;
  function stopAudio() {
    clearTimeout(lectureGarde);
    if (!playing) return;
    if (playing.post.video) {
      if (android() && android().stopVideo) android().stopVideo();
      document.body.classList.remove('video-playing');
    } else if (android() && android().stopVoice) android().stopVoice();
    else $('player').pause();
    playing = null;
  }

  // Fin de lecture (appelé par Android quand le vocal est terminé).
  function voiceEnded() {
    clearTimeout(lectureGarde);
    document.body.classList.remove('video-playing');
    var p = playing;
    playing = null;
    if (p && p.onEnd) p.onEnd();
    setTimeout(checkReminders, 500); // un rappel attendait la fin de la vidéo ou du vocal
  }

  // ---------- Écran d'un nouvel envoi : photo, message, vocal ou vidéo ----------

  var MAX_FILE = 5;
  var passes = {}; // envois sautés (file trop longue) : directement dans le diaporama
  function vaAuDiaporama(p) { return !!(p.image || p.video); }
  function queueUnseen() {
    if (window.papotePaused) return; // en pause : rien ne s'affiche ni n'est marqué « vu »
    // Chaque envoi attend son tour, du plus ancien au plus récent : une nouvelle photo ne
    // remplace jamais celle qui est affichée tant que Mamie ne l'a pas vue (OK ou visage vu).
    for (var i = posts.length - 1; i >= 0; i--) {
      var p = posts[i];
      // Une photo ou un vocal n'est montré que lorsqu'il est téléchargé.
      // « Sans sonner » (17/12) : les photos vont directement dans le diaporama, sans s'afficher en grand.
      if (p.diaporama) continue;
      if (p.seen || shownInOverlay[p.id] || dejaFerme(p.id) || (p.type === 'photo' && !p.image) || (p.type === 'voice' && !p.audio) || (p.type === 'video' && !p.video)) continue;
      shownInOverlay[p.id] = true;
      overlayQueue.push(p);
    }
    // Pas une file sans fin (absente quelques jours) : les 5 photos ou vidéos les plus récentes seulement, les autres
    // restent dans le diaporama (Tanguy, 26/10). Un message écrit ou un vocal n'est nulle part ailleurs : jamais
    // sauté, il garde son tour (Tanguy, 29/12 ; avant, au-delà de 5 envois, il ne s'affichait jamais).
    var enTrop = overlayQueue.filter(vaAuDiaporama).length - MAX_FILE;
    for (var k = 0; enTrop > 0; ) {
      if (!vaAuDiaporama(overlayQueue[k])) { k++; continue; }
      var saute = overlayQueue.splice(k, 1)[0];
      enTrop--;
      passes[saute.id] = true;
      if (saute.garder === false) rebatirDiaporama(); // « Non » sauté : il attend dans le diaporama
    }
    if (!overlayPost && !envoiAttend()) nextOverlay();
  }

  // Envoi effacé par le proche pendant qu'il attend son tour, ou pendant qu'il est affiché : il ne vient pas, ou s'en va
  // sans être compté « vu ». Avant (4e passe, 10/12), la file gardait l'ancien envoi et le montrait quand même ensuite.
  // S'il réapparaît (liste reçue incomplète un moment), il reprend sa place dans la file.
  function oublierEffaces() {
    var ids = {};
    for (var i = 0; i < posts.length; i++) ids[posts[i].id] = posts[i];
    var garde = [];
    for (var j = 0; j < overlayQueue.length; j++) {
      if (ids[overlayQueue[j].id]) garde.push(ids[overlayQueue[j].id]); // la version reçue (voix arrivée depuis…)
      else delete shownInOverlay[overlayQueue[j].id];
    }
    overlayQueue = garde;
    if (overlayPost && !ids[overlayPost.id]) {
      delete shownInOverlay[overlayPost.id];
      delete coeurs[overlayPost.id];
      if (playing && playing.post === overlayPost) stopAudio();
      arreterPhotosEnvoi();
      unwatchSeen('overlay');
      stopSpeaking();
      overlayPost = null;
      // En fondu (Tanguy, 18/12 : jamais une image qui disparaît d'un coup sous les yeux de Mamie). Un nouvel envoi
      // qui s'ouvre pendant le fondu l'interrompt (nextOverlay retire la classe).
      var ov = $('overlay');
      ov.classList.add('sort-doux');
      setTimeout(function () {
        if (!ov.classList.contains('sort-doux')) return;
        ov.classList.remove('sort-doux');
        if (!overlayPost) show(ov, false);
        if (!overlayPost && overlayQueue.length && !envoiAttend()) nextOverlay();
      }, 500);
    }
  }

  // Un nouvel envoi attend la fermeture de ce qui est par-dessus : appel, rappel, carte d'anniversaire, « Redémarrer
  // la tablette ? », ou la veille. Avant (journée de Mamie rejouée, 3e passe, 10/12), il s'ouvrait DESSOUS une carte
  // d'anniversaire ou un rappel : caché, mais lu à voix haute et compté « vu » dès que la caméra voyait Mamie.
  function envoiAttend() {
    return ecranAppelOuvert() || asleep || isShown('reminder-alert') || fenetreDessus() || bonjourOuvert();
  }
  // Carte d'anniversaire, « Redémarrer la tablette ? » ou réglage de la connexion ouverts.
  function fenetreDessus() {
    return (!!$('bday-alert') && isShown('bday-alert')) || redemarrerOuvert() || verifOuvert() || connexionOuverte();
  }
  // « Pas de connexion » touché : la bulle (2 minutes au plus) ou l'écran du Wi-Fi (3 minutes sans toucher). Un rappel ou un
  // envoi attend : il s'ouvrait dessous, sonnait et comptait ses essais sans que personne le voie (relecture du 30/12).
  function connexionOuverte() {
    return !!sansConnexion || !!(window.PapoteBienvenue && window.PapoteBienvenue.wifiOuvert && window.PapoteBienvenue.wifiOuvert());
  }
  function connexionFermee() {
    setTimeout(function () {
      checkReminders();
      if (!overlayPost && overlayQueue.length && !envoiAttend()) nextOverlay();
    }, 0);
  }
  // « Vérifier la caméra » à l'écran (2 minutes au plus) : un envoi ou un rappel attend sa fermeture, comme sous
  // « Redémarrer la tablette ? » ; un appel ou un SOS la referme et passe devant.
  function verifOuvert() { return !!$('verif-camera') && isShown('verif-camera'); }
  // Demandé par appels.js. Ouverture : false si la tablette a mieux à faire (appel, SOS, « Redémarrer ? », pas encore
  // dans sa famille) ; sinon ce qui est à l'écran passe de côté et, la nuit, l'écran se rallume. Fermeture : l'accueil.
  function verifCamera(ouverte) {
    if (!ouverte) {
      setTimeout(function () {
        if (verifOuvert()) return;
        if (!ecranAppelOuvert() && !sosActif()) showView('view-home');
        updateSleep();
        checkReminders();
      }, 350);
      return true;
    }
    if (ecranAppelOuvert() || sosActif() || sosDecompteEnCours() || redemarrerOuvert() || isShown('view-setup')) return false;
    closeOverlayForCall();
    wakeUntil = Date.now() + 150000;
    setTimeout(updateSleep, 0);
    return true;
  }
  function redemarrerOuvert() { return !!redemarrerEl && !redemarrerEl.hasAttribute('hidden'); }

  // Un envoi (vidéo ou vocal) se joue : un rappel ou la carte d'anniversaire attend sa fin, au plus 10 minutes. Avant
  // (3e passe, 10/12), le rappel s'ouvrait sous le lecteur vidéo d'Android (qui passe par-dessus la page) et sa voix
  // couvrait celle du proche.
  function envoiSeJoue() {
    return !!playing && !!playing.post && overlayPost === playing.post && Date.now() - (playing.depuis || 0) < 10 * 60000;
  }

  // ---------- Visage vu : « lu », lecture, puis fermeture à la fin de la durée d'affichage ----------
  // La caméra (appels.js, window.papoteWatchPresence) regarde si quelqu'un est devant la tablette.
  // Dès que son visage est vu, l'envoi ou le rappel est marqué « lu » pour la famille (onSeen),
  // une vidéo ou un vocal se lance, la caméra s'éteint, puis l'écran se ferme tout seul à la fin de la
  // durée d'affichage (au moins 1 minute après le visage, voir APRES_VU_MS) s'il n'a pas touché OK.
  // Jamais vu : l'envoi ou le rappel reste affiché, caméra allumée, pendant la durée réglée par la
  // famille (options.dureeAffichage, 1 à 5 minutes, 5 sans réglage : Tanguy, 27/11), puis il se ferme quand même
  // (pasVu) et la caméra s'éteint (Tanguy, 19/11 ; avant : affiché jusqu'à « OK », la caméra 3 minutes
  // puis 1 minute toutes les 5 minutes, sans fin, et il fallait regarder pile au bon moment).
  // Renvoie false quand la tablette ne sait pas regarder (pas de caméra côté page) : la durée compte quand même.

  // Vue : il reste au moins 1 minute de plus, et 1 minute après la fin d'une vidéo ou d'une lecture à voix haute
  // (Tanguy, 19/11 ; avant : toujours 2 minutes après le visage, même s'il restait du temps).
  var APRES_VU_MS = 60000;
  var AFFICHAGE_MIN = 1, AFFICHAGE_MAX = 5, AFFICHAGE_DEFAUT = 5; // minutes (mêmes bornes dans Sync.java et l'app famille)
  var watchers = {};

  function dureeAffichageMs() {
    var m = Math.round(Number(options && options.dureeAffichage));
    if (!(m >= AFFICHAGE_MIN && m <= AFFICHAGE_MAX)) m = AFFICHAGE_DEFAUT;
    return m * 60000;
  }

  // occupe() : une vidéo joue ou la tablette lit à voix haute (on ne ferme pas pendant, ni dans la minute qui suit).
  function watchSeen(slot, onSeen, close, pasVu, occupe) {
    unwatchSeen(slot);
    var w = { stop: null, timer: null, fin: null, finA: 0, vuA: 0, libreA: 0 };
    watchers[slot] = w;
    var eteindre = function () {
      try { if (typeof w.stop === 'function') w.stop(); } catch (e) { }
      w.stop = null;
    };
    // Vue : fermeture à la fin de la durée d'affichage, jamais moins d'1 minute après le visage, ni moins
    // d'1 minute après la fin d'une vidéo ou d'une lecture. Regardé toutes les 2 secondes.
    var fermerQuandFini = function () {
      if (watchers[slot] !== w) return;
      var now = Date.now();
      var pris = false;
      try { pris = !!(occupe && occupe()); } catch (e) { }
      if (pris) w.libreA = now + APRES_VU_MS;
      if (pris || now < Math.max(w.finA, w.vuA + APRES_VU_MS, w.libreA)) { w.timer = setTimeout(fermerQuandFini, 2000); return; }
      unwatchSeen(slot);
      close();
    };
    var vu = function () {
      if (watchers[slot] !== w || w.timer) return;
      clearTimeout(w.fin);
      eteindre(); // visage vu : la caméra s'éteint tout de suite
      console.warn('Visage vu (' + slot + ')');
      // Elle est là : le carillon d'arrivée s'arrête.
      try { if (android() && android().carillonStop) android().carillonStop(); } catch (e) { }
      w.vuA = Date.now();
      try { onSeen(); } catch (e) { console.warn('Visage vu : ' + e); }
      w.timer = setTimeout(fermerQuandFini, 2000);
    };
    // La durée d'affichage : repart de zéro à chaque toucher (elle est là, on ne ferme pas sous son doigt).
    w.attendre = function () {
      if (watchers[slot] !== w) return;
      w.finA = Date.now() + dureeAffichageMs();
      if (w.timer) return; // déjà vue : fermerQuandFini suit la nouvelle fin
      clearTimeout(w.fin);
      w.fin = setTimeout(function () {
        if (watchers[slot] !== w || w.timer) return;
        unwatchSeen(slot); // la caméra s'éteint
        console.warn('Pas de visage (' + slot + ') : fermé sans être vu');
        try { if (android() && android().carillonStop) android().carillonStop(); } catch (e) { }
        try { pasVu(); } catch (e) { console.warn('Pas vu : ' + e); }
      }, dureeAffichageMs());
    };
    w.attendre();
    var regarder = function () {
      if (typeof window.papoteWatchPresence !== 'function') return false;
      try { w.stop = window.papoteWatchPresence(vu, slot === 'reminder' ? 'rappel' : 'envoi'); } catch (e) { return false; }
      return true;
    };
    if (regarder()) return true;
    // La page des appels (appels.js, qui tient la caméra) n'est pas encore chargée : Papote vient de se relancer
    // (mise à jour, redémarrage) et rouvre le rappel resté à l'écran. Avant (11/12), il n'était alors
    // jamais regardé : ni lu à voix haute, ni « vu » pour la famille. On réessaie toutes les 2 secondes tant qu'il
    // est affiché. Un envoi n'attend pas : sans caméra il est tout de suite lu ou lancé (voir showOverlay).
    console.warn('Caméra : pas de détection de visage');
    if (slot !== 'reminder') return false;
    w.essai = setInterval(function () {
      if (watchers[slot] !== w) { clearInterval(w.essai); return; }
      if (regarder()) clearInterval(w.essai);
    }, 2000);
    return false;
  }

  function unwatchSeen(slot) {
    var w = watchers[slot];
    if (!w) return;
    delete watchers[slot];
    clearTimeout(w.timer);
    clearTimeout(w.fin);
    clearInterval(w.essai);
    try { if (typeof w.stop === 'function') w.stop(); } catch (e) { }
  }

  // Un toucher : quelqu'un est là, la durée d'affichage repart de zéro.
  document.addEventListener('pointerdown', function () {
    for (var k in watchers) if (watchers[k] && watchers[k].attendre) watchers[k].attendre();
  }, true);

  // Envois fermés sans avoir été vus : ils ne reviennent pas en grand, même après un rechargement de
  // la page (mise à jour, redémarrage). Gardés dans la page ; seuls les 200 derniers servent.
  var fermesSansVu = (function () {
    try { return JSON.parse(localStorage.getItem('papote.envoisFermes')) || []; } catch (e) { return []; }
  })();
  // Un envoi fermé sans être vu revient en grand UNE fois, environ 1 heure après, avec le son d'arrivée (Tanguy,
  // 16/12 : « avec le son sinon ça sert à rien »). Jamais la nuit, pendant un appel ou sous une autre fenêtre : il
  // attend (la nuit : le matin, s'il a moins de 24 heures). Pas vu cette deuxième fois : fermé pour de bon.
  // id -> { a: heure du retour (ms), fait: true une fois revenu }. Gardé dans la page (survit à une mise à jour).
  var RETOUR_APRES_MS = 60 * 60000, RETOUR_MAX_MS = 24 * 3600000;
  var aRevoir = (function () {
    try { return JSON.parse(localStorage.getItem('papote.envoisARevoir')) || {}; } catch (e) { return {}; }
  })();
  function garderARevoir() {
    try { localStorage.setItem('papote.envoisARevoir', JSON.stringify(aRevoir)); } catch (e) { }
  }
  // Fermé sans être vu : la première fois il est mis de côté pour son retour, la deuxième fois il est fermé pour de bon.
  function fermerSansVuEnvoi(p) {
    if (!p || p.seen) return;
    passes[p.id] = true;
    if (p.garder === false) rebatirDiaporama(); // « Non » raté en grand : il attend dans le diaporama
    if (!aRevoir[p.id]) { aRevoir[p.id] = { a: Date.now() + RETOUR_APRES_MS }; garderARevoir(); return; }
    delete aRevoir[p.id]; // d'abord : tant qu'il y est, noterFerme le croit déjà noté et il revenait après une relance (31/12)
    noterFerme(p.id);
    garderARevoir();
  }
  // Regardé toutes les 2 secondes : un envoi dont l'heure de retour est passée, rien d'autre à l'écran.
  function revoirUnEnvoi() {
    if (overlayPost || overlayQueue.length || envoiAttend() || window.papotePaused) return;
    var now = Date.now(), change = false;
    for (var id in aRevoir) {
      var r = aRevoir[id];
      if (r.fait) { if (now - r.a > RETOUR_MAX_MS) { delete aRevoir[id]; noterFerme(id); change = true; } continue; }
      if (now < r.a) continue;
      var p = null;
      for (var i = 0; i < posts.length; i++) if (posts[i].id === id) { p = posts[i]; break; }
      // Effacé par le proche, vu entre-temps (dans le diaporama) ou trop vieux : il ne revient pas.
      if (!p || p.seen || now - r.a > RETOUR_MAX_MS) { delete aRevoir[id]; if (p && !p.seen) noterFerme(id); change = true; continue; }
      r.fait = true;
      garderARevoir();
      try { if (android() && android().carillonRetour) android().carillonRetour(); } catch (e) { }
      console.warn('Envoi pas vu : il revient une fois (' + id + ')');
      overlayQueue.push(p);
      nextOverlay();
      return;
    }
    if (change) garderARevoir();
  }
  function dejaFerme(id) { return fermesSansVu.indexOf(id) >= 0 || !!aRevoir[id]; }
  function noterFerme(id) {
    if (dejaFerme(id)) return;
    fermesSansVu.push(id);
    if (fermesSansVu.length > 200) fermesSansVu = fermesSansVu.slice(-200);
    try { localStorage.setItem('papote.envoisFermes', JSON.stringify(fermesSansVu)); } catch (e) { /* sans stockage : jusqu'au rechargement */ }
  }

  // Un appel arrive : la photo ou le message affiché s'efface, sans être compté comme vu ;
  // il revient en tête de file à la fin de l'appel, avec ceux qui attendaient.
  function closeOverlayForCall() {
    // « Vérifier la caméra » à l'écran (appels.js) : l'appel ou la fenêtre qui arrive passe devant.
    try { if (window.papoteVerifFermer) window.papoteVerifFermer('interrompue'); } catch (e) { }
    // La voix (lecture d'un envoi ou d'un rappel) se tait aussi : elle continuait sur la sonnerie, et dans l'appel
    // si Mamie décrochait vite (journée de Mamie rejouée, 2e passe, 10/12).
    interrompreBonjour();
    stopSpeaking();
    // Un rappel ouvert passe aussi de côté tout de suite (appel qui sonne, « Redémarrer ? ») : il restait regardé par la
    // caméra et compté « vu » dessous jusqu'à la minute suivante (4e passe, 10/12). Juste après : l'écran qui le couvre
    // est alors affiché.
    if (alerting && !alerting.hidden) setTimeout(checkReminders, 0);
    if (!overlayPost) return;
    stopAudio();
    arreterPhotosEnvoi();
    envoyerCoeur(overlayPost);
    overlayQueue.unshift(overlayPost);
    unwatchSeen('overlay');
    overlayPost = null;
    show($('overlay'), false);
  }
  setInterval(function () {
    if (!overlayPost && overlayQueue.length && !envoiAttend()) nextOverlay();
    revoirUnEnvoi();
    couvrirVideoDiaporama();
  }, 2000);

  function setOverlayActions(visible, withReplay) {
    show($('overlay-actions'), visible);
    show($('overlay-replay'), !!withReplay);
  }

  function nextOverlay() {
    $('overlay').classList.remove('sort-doux'); // fondu de sortie d'un envoi supprimé : interrompu
    arreterPhotosEnvoi();
    unwatchSeen('overlay');
    stopSpeaking();
    // La nuit, écran en veille : l'envoi attend le réveil ou un toucher (pas de caméra allumée
    // sous l'écran noir, ni de lecture à voix haute, ni de « vu » pour un envoi pas montré).
    var precedent = overlayPost;
    envoyerCoeur(precedent);
    if (asleep) { overlayPost = null; show($('overlay'), false); return; }
    overlayPost = overlayQueue.shift() || null;
    if (!overlayPost) {
      show($('overlay'), false);
      // Le dernier envoi a été vu (visage, toucher, OK) : elle est là, les photos pas encore vues passent d'abord.
      if (precedent && precedent.seen) nonVuesEnPremier();
      return;
    }
    var p = overlayPost;
    noteVoix(overlayText(p), p.voice, p.announce);
    // Visage vu : « lu », et une vidéo ou un vocal démarre tout seul.
    var watching = watchSeen('overlay', function () {
      if (overlayPost !== p) return;
      noteSeen();
      markSeen(p);
      // Après le carillon d'arrivée (sinon les deux sons se mélangent), et pour un envoi tout juste
      // arrivé, après sa voix (le serveur la crée une seconde ou deux après la photo).
      apresCarillon(function () {
        if (overlayPost !== p) return;
        if (p.audio || p.video) { listenOverlay(); return; }
        attendreVoix(p, function () {
          if (overlayPost === p) speakOnce(p.id, overlayText(p)); // lu une fois tout seul ; « Écouter » pour réécouter
        });
      });
    }, function closeWhenDone() {
      if (overlayPost !== p) return;
      // On ne coupe pas une vidéo ou un vocal en cours : on attend la fin.
      if (playing && playing.post === p) { setTimeout(closeWhenDone, 10000); return; }
      envoyerCoeur(p);
      markSeen(p);
      nextOverlay();
    }, function fermerSansVu() {
      if (overlayPost !== p) return;
      // Une vidéo ou un vocal lancé au doigt n'est pas coupé : on attend la fin.
      if (playing && playing.post === p) { setTimeout(fermerSansVu, 10000); return; }
      envoyerCoeur(p); // un cœur mis : elle l'a vu, même sans visage
      // Personne pendant la durée réglée : il se ferme sans être « vu » (la famille le voit « pas encore vu »).
      // Une photo est déjà dans le diaporama ; une vidéo y entre (comme un envoi sauté). Il revient une fois, 1 heure
      // après (fermerSansVuEnvoi).
      fermerSansVuEnvoi(p);
      nextOverlay();
    }, function () {
      return (playing && playing.post === p) || speech !== 'idle';
    });
    var mode = p.image ? 'photo' : p.type === 'voice' ? 'voice' : p.type === 'video' ? 'video' : 'message';
    var media = mode === 'voice' || mode === 'video';
    // Photo, vidéo et message : le grand mot signé à gauche, l'image à droite (classe papier).
    // Message : le mot seul sur toute la largeur, signé du prénom avec la photo du proche sur le côté s'il en a une.
    var papier = mode === 'photo' || mode === 'video' || mode === 'message';
    // Message : la photo du proche en grand rond à gauche du mot (Tanguy, 11/12) ; sans photo de profil, le mot seul comme avant.
    var portrait = mode === 'message' ? faceOf(p) : null;
    $('overlay').className = 'overlay ln mode-' + mode + (papier ? ' papier' : '') + (mode === 'message' ? ' seul' : '') + (portrait ? ' visage' : '');
    show($('overlay-portrait'), !!portrait);
    $('overlay-portrait').setAttribute('src', portrait || BLANK);
    // Message ou photo : en haut, qui l'envoie (visage, prénom, quand) ; dessous, son mot ou sa légende.
    // Vocal ou vidéo : le visage au-dessus de « Une vidéo de … ».
    var text = mode === 'message' ? p.text
      : mode === 'photo' ? (legende(p.text) || motParDefaut(p))
        : mode === 'voice' ? 'Un message vocal ' + deOuD(p.authorName) + p.authorName
          : legende(p.text) || motParDefaut(p); // sans légende : un des mots par défaut, comme une photo
    fillHead(media ? null : p);
    // Photo : pas de petit mot seul en bout de ligne (« Je » / « t’embrasse »), il reste avec le suivant.
    // Ponctuation française (« ! », « ? », « : ») jamais seule en début de ligne.
    // « week-end » d'un bloc, jamais « week- » puis « end » (un signe invisible, U+2060, après le trait d'union).
    $('overlay-text').textContent = papier ? text.replace(/(\S{2,8}-)(?=[^\s-]{2,8}(?:[\s.,!?]|$))/g, '$1\u2060').replace(/(^|\s)(\S{1,2})\s/g, '$1$2 ').replace(/\s+([!?:;»])/g, ' $1') : text;
    $('overlay-text').className = 'ln-text ' + (mode === 'photo' ? 'size-m' + (text.length > 40 ? ' long' : '') + (text.length > 65 ? ' tres-long' : '')
      : mode === 'message' ? 'msg-' + (text.length <= 60 ? 'court' : text.length <= 110 ? 'moyen' : 'long') : sizeClass(text));
    show($('overlay-text'), !!text);
    $('overlay-text').style.fontSize = '';
    if (papier) setTimeout(function () { ajusterTexte($('overlay-text')); }, 0);
    showListenButtons();
    $('overlay-from').textContent = '';
    if (papier) signer(p);
    show($('overlay-from'), papier);
    $('overlay-from').className = 'ln-sign';
    $('overlay-from').style.fontSize = $('overlay-from').style.height = '';
    majCoeur();
    var face = faceOf(p);
    show($('overlay-face'), media && !!face);
    if (media && face) $('overlay-face').setAttribute('src', face);
    // Photo : à droite, sur toute la hauteur.
    show($('ln-media'), papier && mode !== 'message');
    show($('overlay-media-play'), mode === 'video');
    if (mode === 'video') videoPoster(p);
    $('overlay-close').textContent = 'OK';
    if (mode === 'photo') {
      photoOverlay(p, p.image);
      // Plusieurs photos dans le même envoi : elles passent l'une après l'autre en grand, toutes les
      // 10 secondes et en boucle (Tanguy, 29/10 puis 11/11 : 6 s, c'était trop vite). Tant qu'une
      // photo n'a pas été montrée, le bouton dit « Suivante » et passe à elle ; « OK » ne revient,
      // et ne ferme, qu'une fois toutes vues (avant, OK sur la 1re fermait sans montrer les autres).
      var toutes = [p.image].concat(p.images || []);
      if (toutes.length > 1) {
        overlayPhotos = { post: p, liste: toutes, n: 0, vues: { 0: true }, nbVues: 1, tour: null, dernierOk: 0 };
        relancerTourPhotos();
        majBoutonPhotos();
      }
    }
    show($('ln-playzone'), media);
    $('overlay-play').className = 'ln-play';
    $('overlay-play').querySelector('.label').textContent = mode === 'video' ? 'Regarder' : 'Écouter';
    $('overlay-replay').querySelector('.label').textContent = mode === 'video' ? 'Revoir' : 'Réécouter';
    // Vocal ou vidéo : d'abord seulement « Écouter » / « Regarder » ; le reste vient une fois fini.
    setOverlayActions(!media, false);
    laisserPlace();
    show($('overlay'), true);
    apparu('overlay');
    couvrirVideoDiaporama();
    // Sans caméra, on ne peut pas savoir s'il a été vu : un message compte comme lu à l'affichage,
    // une vidéo ou un vocal se lance tout de suite.
    if (!watching) {
      if (mode === 'message') markSeen(p);
      if (media) listenOverlay();
    }
  }

  var OVERLAY_PHOTO_MS = 10000;
  // Envoi de plusieurs photos affiché : la liste, celle montrée, celles déjà vues.
  var overlayPhotos = null;

  function arreterPhotosEnvoi() {
    if (overlayPhotos) clearInterval(overlayPhotos.tour);
    overlayPhotos = null;
  }

  function montrerPhotoEnvoi(i) {
    var e = overlayPhotos;
    if (!e || overlayPost !== e.post) return;
    e.n = i;
    if (!e.vues[i]) { e.vues[i] = true; e.nbVues++; }
    photoOverlay(e.post, e.liste[i]);
    majBoutonPhotos();
  }

  // Le défilement repart de zéro à chaque photo montrée (après « Suivante », 10 s pleines).
  function relancerTourPhotos() {
    var e = overlayPhotos;
    if (!e) return;
    clearInterval(e.tour);
    e.tour = setInterval(function () {
      if (overlayPhotos !== e || overlayPost !== e.post) { clearInterval(e.tour); return; }
      montrerPhotoEnvoi((e.n + 1) % e.liste.length);
    }, OVERLAY_PHOTO_MS);
  }

  function majBoutonPhotos() {
    var e = overlayPhotos;
    $('overlay-close').textContent = e && e.nbVues < e.liste.length ? 'Suivante' : 'OK';
    majCoeur();
    // « Suivante » est plus large que « OK » : bouton resserré, il dépassait de la carte à côté d'une photo en largeur (24/11).
    $('overlay-close').classList.toggle('suivante', $('overlay-close').textContent === 'Suivante');
  }

  // « Suivante » : la photo d'après ; renvoie false quand toutes ont été vues (OK ferme alors).
  // Un double toucher ne saute pas une photo : un second appui dans la seconde est ignoré.
  function photoSuivante() {
    var e = overlayPhotos;
    if (!e || overlayPost !== e.post || e.nbVues >= e.liste.length) return false;
    var now = Date.now();
    if (now - e.dernierOk < 1000) return true;
    e.dernierOk = now;
    markSeen(e.post); // elle a touché : elle est là, l'envoi est « vu » (Tanguy, 24/11)
    montrerPhotoEnvoi((e.n + 1) % e.liste.length);
    relancerTourPhotos();
    return true;
  }
  // Une photo de l'envoi affiché, en grand. En paysage : elle prend toute la largeur, le mot passe
  // dessous en bandeau ; en hauteur : la place de la photo suit ses proportions (entière, sans fond flou).
  function photoOverlay(p, src) {
    var probe = new Image();
    $('overlay').style.removeProperty('--photo-ratio');
    $('overlay').className = $('overlay').className.replace(' wide', '');
    probe.onload = function () {
      if (overlayPost !== p || !probe.naturalHeight) return;
      $('overlay').style.setProperty('--photo-ratio', String(probe.naturalWidth / probe.naturalHeight));
      if (probe.naturalWidth > probe.naturalHeight * 1.1) {
        $('overlay').className = 'overlay ln mode-photo papier wide';
      }
      // La carte change de largeur avec la photo : le texte est réajusté.
      $('overlay-text').style.fontSize = '';
      setTimeout(function () { ajusterTexte($('overlay-text')); }, 0);
    };
    probe.src = src;
    setPicture($('overlay-img'), src);
    $('overlay-img-bg').style.backgroundImage = 'none';
    tinyCopy(src, function (bg) { $('overlay-img-bg').style.backgroundImage = bg; });
  }

  // « aujourd'hui à 14h30 », « hier à 9h05 », « il y a 3 jours »
  function sentLabel(ms) {
    if (!ms) return '';
    var d = new Date(ms);
    var day = dayLabel(ms);
    return day === "aujourd'hui" || day === 'hier' ? day + ' à ' + d.getHours() + 'h' + pad(d.getMinutes()) : day;
  }

  // Légende d'une photo : 60 caractères au plus (limite de l'app famille) ; les anciens envois plus
  // longs sont coupés au dernier mot, avec « … ».
  // Photo sans légende : un petit mot choisi parmi plusieurs (toujours le même pour un envoi donné).
  var MOTS = ['Je pense fort à toi', 'Un petit coucou !', 'Gros bisous !', 'Une pensée pour toi',
    'Je t’embrasse fort', 'Plein de bisous !', 'Bonne journée !'];
  function motParDefaut(p) {
    var id = (p && p.id) || '', h = 0;
    for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973;
    return MOTS[h % MOTS.length];
  }

  function legende(t) {
    t = (t || '').trim();
    // Jusqu'à 100 caractères en entier (le texte rapetisse pour tenir, Tanguy 26/10 : T30) ; au-delà, coupé.
    if (t.length <= 100) return t;
    var cut = t.slice(0, 99);
    var sp = cut.lastIndexOf(' ');
    return (sp > 70 ? cut.slice(0, sp) : cut).replace(/[\s,;:.]+$/, '') + '…';
  }

  // Mot d'une photo : jamais un mot coupé en deux. Si le plus long mot (ou « Je t’embrasse », collés)
  // dépasse la carte, le texte rapetisse juste assez pour tenir.
  function ajusterTexte(el, sousBoutons) {
    if (!el || el.hidden || !el.clientWidth) return;
    var taille = parseFloat(getComputedStyle(el).fontSize);
    var carte = el.parentNode;
    // Trop large (un mot) ou trop haut (message long) pour la carte : on rapetisse.
    // Rappel, anniversaire (sousBoutons) : la carte plus haute que sa place passait sur les boutons du bas ; on rapetisse aussi.
    var note = el, bois;
    while (note && !/(^| )ln-note( |$)/.test(note.className || '')) note = note.parentNode;
    bois = note && note.parentNode;
    function tropHaute() {
      if (!sousBoutons || !note || !bois || !bois.clientHeight) return false;
      var racine = bois.parentNode && bois.parentNode.parentNode, boutons = racine && racine.querySelector ? racine.querySelector('.ln-actions') : null;
      // Positions de mise en page (offsetTop), pas à l'écran : la carte arrive en glissant, sa place finale seule compte.
      function haut(e) { var y = 0; while (e) { y += e.offsetTop; e = e.offsetParent; } return y; }
      return !!(boutons && boutons.offsetHeight && haut(note) + note.offsetHeight > haut(boutons) - 2);
    }
    for (var i = 0; i < 14 && (el.scrollWidth > el.clientWidth + 1 || carte.scrollHeight > carte.clientHeight + 1 || tropHaute()); i++) {
      taille *= 0.92;
      el.style.fontSize = taille + 'px';
    }
  }

  function fillHead(p) {
    var head = $('overlay-head');
    while (head.firstChild) head.removeChild(head.firstChild);
    if (!p) return;
    var face = faceOf(p);
    var avatar;
    if (face) {
      avatar = document.createElement('img');
      avatar.setAttribute('src', face);
      avatar.setAttribute('alt', '');
    } else {
      // Sans photo de profil : l'initiale dans un rond.
      avatar = document.createElement('span');
      avatar.textContent = (p.authorName || '?').charAt(0).toUpperCase();
    }
    avatar.className = 'head-face';
    head.appendChild(avatar);
    var who = document.createElement('div');
    who.className = 'head-who';
    var name = document.createElement('span');
    name.className = 'head-name';
    name.textContent = p.authorName || '';
    var when = document.createElement('span');
    when.className = 'head-when';
    when.textContent = sentLabel(p.createdAt);
    who.appendChild(name);
    who.appendChild(when);
    head.appendChild(who);
  }

  // Première image de la vidéo, à droite du mot (et en fond flou), avant qu'elle soit lancée.
  function videoPoster(p) {
    $('overlay').style.removeProperty('--photo-ratio');
    $('overlay-img').setAttribute('data-url', '');
    $('overlay-img').setAttribute('src', BLANK);
    $('overlay-img').style.backgroundImage = 'none';
    $('overlay-img-bg').style.backgroundImage = 'none';
    // Un seul <video> d'aperçu à la fois, toujours libéré : une vidéo qui ne se charge pas (ou jamais
    // jusqu'à « seeked ») gardait son élément en vie, un par vidéo reçue (essai d'endurance, 05/11).
    libererApercu();
    var v = document.createElement('video');
    apercuVideo = v;
    v.muted = true;
    v.preload = 'auto';
    v.addEventListener('error', libererApercu);
    apercuTimer = setTimeout(libererApercu, 20000);
    v.addEventListener('loadeddata', function () { try { v.currentTime = Math.min(0.5, (v.duration || 1) / 2); } catch (e) { /* tant pis */ } });
    v.addEventListener('seeked', function () {
      if (overlayPost !== p || !v.videoWidth) return;
      try {
        var c = document.createElement('canvas');
        c.width = v.videoWidth;
        c.height = v.videoHeight;
        c.getContext('2d').drawImage(v, 0, 0);
        var url = c.toDataURL('image/jpeg', 0.85);
        // Même place que pour une photo : en hauteur selon ses proportions, en largeur plus large et zoomée.
        $('overlay').style.setProperty('--photo-ratio', String(v.videoWidth / v.videoHeight));
        if (v.videoWidth > v.videoHeight * 1.1) $('overlay').className = 'overlay ln mode-video papier wide';
        // Très haute (9/16, « très très fin », Tanguy 09/12) : cadre élargi, image zoomée (voir playVoice).
        else if (v.videoWidth < v.videoHeight * 0.74 && $('overlay').className.indexOf(' tres-haut') < 0) $('overlay').className += ' tres-haut';
        $('overlay-text').style.fontSize = '';
        setTimeout(function () { ajusterTexte($('overlay-text')); }, 0);
        setPicture($('overlay-img'), url);
        $('overlay-img-bg').style.backgroundImage = 'url("' + url + '")';
      } catch (e) { /* pas d'image : le fond reste uni */ }
      libererApercu();
    });
    v.src = p.video;
  }

  var apercuVideo = null, apercuTimer = null;
  function libererApercu() {
    clearTimeout(apercuTimer);
    apercuTimer = null;
    var v = apercuVideo;
    apercuVideo = null;
    if (!v) return;
    try { v.removeAttribute('src'); v.load(); } catch (e) { /* déjà libre */ }
  }

  function listenOverlay() {
    var p = overlayPost;
    if (!p || !(p.audio || p.video) || playing) return;
    $('overlay-play').className = 'ln-play playing';
    $('overlay-play').querySelector('.label').textContent = p.video ? 'Lecture…' : 'Écoute…';
    setOverlayActions(false);
    playVoice(p, function () {
      if (overlayPost !== p) return;
      show($('ln-playzone'), false);
      setOverlayActions(true, !p.video); // vidéo : pas de « Revoir », toucher l'image la relance
    });
  }

  function replayOverlay() {
    show($('ln-playzone'), true);
    listenOverlay();
  }

  // ---------- Données venant d'Android ----------

  // ---------- Chargement du démarrage ----------
  // Visible au moins un instant (pas de clignement), retiré dès qu'Android a parlé, 20 s au plus.

  var bootStart = Date.now();
  var bootDone = false;

  // Démarrage lent (connexion faible) : au bout de 2 s, un mot qui change toutes les 3 s pour faire
  // passer le temps (Tanguy, 2/11). Rien tant que le démarrage est rapide.
  var BOOT_NOTES = ['Papote se réveille…', 'On cherche les photos de la famille…', 'On regarde la météo…', 'On y est presque…'];
  (function animerBoot() {
    var note = $('boot-note');
    if (!note) return;
    var i = 0;
    function suivant() {
      if (bootDone || !note.parentNode) return;
      note.textContent = BOOT_NOTES[Math.min(i, BOOT_NOTES.length - 1)];
      note.className = 'boot-note visible';
      i++;
      if (i < BOOT_NOTES.length) setTimeout(suivant, 3000);
    }
    setTimeout(suivant, 2000);
  })();

  // Un envoi, un rappel ou la carte d'anniversaire s'ouvre pendant que le logo du démarrage est encore là : le logo s'en
  // va tout de suite (fondu d'une demi-seconde). Papote relancée (mise à jour à distance, coupure de courant), ils
  // s'ouvraient SOUS le logo (jusqu'à 20 s), étaient lus à voix haute et comptés « vus » sans que Mamie les voie
  // (journée de Mamie rejouée, 4e passe, 10/12). Ce qui s'ouvre EST ce qu'il y a à voir : pas besoin d'attendre l'accueil.
  function laisserPlace() {
    var boot = $('boot');
    bootDone = true;
    if (!boot || /\bgone\b/.test(boot.className)) return;
    boot.className = 'boot gone';
    setTimeout(function () { if (boot.parentNode) boot.parentNode.removeChild(boot); }, 500);
  }

  function hideBoot() {
    if (bootDone) return;
    bootDone = true;
    setTimeout(function () {
      var boot = $('boot');
      if (!boot) return;
      boot.className = 'boot gone';
      setTimeout(function () { if (boot.parentNode) boot.parentNode.removeChild(boot); }, 500);
    }, Math.max(0, 1200 - (Date.now() - bootStart)));
  }
  setTimeout(hideBoot, 20000);

  // Démarrage d'un coup (Tanguy, 28/10) : le logo reste tant que l'accueil n'est pas prêt — les envois
  // reçus, la photo du cadre chargée, la météo et les proches arrivés — puis tout apparaît ensemble.
  // Ce qui tarde (pas d'internet, pas de ville) n'attend pas plus de 6 s après les envois.
  var pret = { envois: false, photo: false, meteo: false, proches: false };
  var envoisRecusA = 0;
  function bootPret(quoi) {
    if (bootDone) return;
    pret[quoi] = true;
    if (!pret.envois) return;
    if (!envoisRecusA) { envoisRecusA = Date.now(); setTimeout(hideBoot, 6000); }
    if (pret.photo && pret.meteo && pret.proches) hideBoot();
  }

  // Arrivée propre (Tanguy, 29/12) : « Bonjour », puis l'accueil, et rien en grand. Ce qui attendait déjà quand l'accueil
  // apparaît ne s'ouvre pas : rappel dont l'heure est passée (ou dont l'annonce « Dans 15 minutes » aurait déjà dû venir),
  // carte d'anniversaire du matin (le bandeau de l'accueil reste). Les photos et vidéos vont au diaporama (Sync.java,
  // ChezPapote.auDiaporama). Tout ce qui vient APRÈS s'affiche comme d'habitude ; les appels et le SOS ne changent pas.
  // Heure gardée : la page peut se recharger juste après. 0 : pas d'arrivée connue ; -1 : horloge pas encore sûre.
  var arriveeLe = 0;
  try { arriveeLe = Number(localStorage.getItem('papote.arriveeLe')) || 0; } catch (e) { }
  function noterArrivee() {
    arriveeLe = heureSure() ? Date.now() : -1;
    try { localStorage.setItem('papote.arriveeLe', String(arriveeLe)); } catch (e) { }
  }
  function arrivee() {
    if (arriveeLe === -1 && heureSure()) noterArrivee();
    return arriveeLe;
  }
  // « Bonjour » vient de finir : l'accueil n'apparaît que maintenant. Pas pour un « Redire Bonjour » des jours d'après.
  function finArrivee() {
    var a = arrivee();
    if (a > 0 && Date.now() - a < 10 * 60000) noterArrivee();
  }
  // Ce moment d'aujourd'hui (minutes depuis minuit) était-il déjà passé quand l'accueil est apparu ?
  function avantArrivee(minutes) {
    var a = arrivee();
    if (a <= 0) return false;
    var d = new Date();
    d.setHours(0, minutes, 0, 0);
    return d.getTime() <= a;
  }

  var etatAvant = '';
  function onStatus(status) {
    if (status.state !== 'ok') hideBoot(); // accueil normal : on attend qu'il soit prêt (bootPret)
    // Passage à « ok » (installation finie, réseau revenu) : la page des appels rejoint la famille tout de
    // suite au lieu d'attendre son réessai de la minute (première photo et premier appel sans retard).
    if (status.state === 'ok' && etatAvant && etatAvant !== 'ok' && window.papoteAppelsRejoindre) {
      try { window.papoteAppelsRejoindre(); } catch (e) { }
    }
    if (status.state === 'ok' && etatAvant === 'welcome') noterArrivee();
    etatAvant = status.state;
    // Première installation chez le client : nom, wifi, puis appairage (bienvenue.js).
    if (window.PapoteBienvenue) {
      // Pas encore de famille (ou remise sur Bienvenue) : pas d'écran « en pause » d'une famille d'avant.
      chezPapote = status.state === 'welcome' && (status.step === 'atelier' || status.step === 'voyage') ? status : null;
      if (status.state === 'welcome') {
        setPaused('');
        // Premier allumage chez le client : « Bonjour Mamie Jeanne » d'abord, même sans internet (23/12).
        if (status.step === 'voyage') bonjourSiDemande();
        if (bonjourEtat !== 2) window.PapoteBienvenue.show(status);
        return;
      }
      // La tablette vient d'entrer dans sa famille : « Bonjour Emma », une fois, puis l'accueil (09/12).
      // Redit à la demande de Papote (« Redire Bonjour » dans l'admin, 10/12 : remise en main propre d'une tablette
      // installée avant) : jamais par-dessus un appel ou un SOS ; il attend le « ok » suivant.
      // Relecture du lot v (10/12) : « jamais par-dessus un appel » ne regardait que la visio. « Bonjour » (posé au-dessus
      // de l'écran d'appel) pouvait couvrir 6 s un appel par la carte SIM, « Qui voulez-vous appeler ? » ou le décompte
      // du SOS, sans « Annuler » ni « Raccrocher ». Et, retenu par un appel, il attendait le prochain changement d'état
      // (réseau perdu puis revenu) : parfois des heures ou des jours plus tard. Il vient maintenant dès que l'écran
      // d'appel est fermé (bonjourSiDemande) ; pas dans les 10 minutes : il est oublié, comme une demande trop ancienne.
      if (status.state === 'ok') bonjourSiDemande();
      if (bonjourEtat === 1 || bonjourEtat === 2) return;
      // Fin de l'installation : l'écran de bienvenue reste jusqu'aux premiers envois (6 s au plus),
      // au lieu d'un accueil vide pendant 2 s (relecture du 28/10).
      if (status.state === 'ok' && !hasData && !bienvenueAttend) {
        bienvenueAttend = true;
        setTimeout(finBienvenue, 6000);
      }
      if (!bienvenueAttend) window.PapoteBienvenue.hide();
    }
    if (status.state === 'setup') {
      $('setup-detail').textContent = status.message || '';
      if (!hasData) showView('view-setup');
    } else {
      if (isShown('view-setup')) showView('view-home');
    }
  }

  // « Bonjour » : 0 rien, 1 on attend le prénom et les proches (5 s au plus, l'écran d'attente reste), 2 affiché,
  // 3 fini. Android ne l'oublie (bonjourDit) qu'une fois l'écran vu jusqu'au bout : éteinte en plein « Bonjour »,
  // la tablette le redit au rallumage.
  var bonjourEtat = 0;
  // Encore chez Papote (préparation, réparation) : rien ne s'affiche, rien ne sonne (Sync.java, ChezPapote.java).
  var chezPapote = null;
  var bonjourVoix = null;
  var bonjourTexte = '';
  var bonjourRetard = null;
  var bonjourRetenuA = 0;
  function bonjourSiDemande() {
    clearTimeout(bonjourRetard);
    if ((etatAvant !== 'ok' && !(chezPapote && chezPapote.step === 'voyage')) || !(bonjourEtat === 0 || bonjourEtat === 3)) return;
    var a = android();
    var demande = false;
    try { demande = !!(a && a.bonjourADire && a.bonjourADire()); } catch (e) { demande = false; }
    if (!demande) { bonjourRetenuA = 0; return; }
    // Au premier allumage, jamais « Bonjour » sans prénom (Tanguy, 23/12) : il viendra une fois la famille lue.
    var connu = familyName || (chezPapote && chezPapote.nom);
    if (chezPapote && (!connu || connu === 'Votre proche')) return;
    // Écran éteint (veille du soir), abonnement en pause ou tablette verrouillée, ou un envoi, un rappel, la carte
    // d'anniversaire, « Redémarrer ? » à l'écran : il attend, sans être oublié (journée de Mamie rejouée, 5e passe,
    // 10/12). Avant, touché le soir, il était dit à voix haute dans le noir puis oublié ; touché pendant une photo,
    // il la couvrait 6 s. Il vient dès que l'écran est libre (au réveil du matin, ou au toucher qui rallume l'écran).
    // Page relancée la nuit (mise à jour) : les heures de veille de la famille ne sont pas encore arrivées (premiers
    // envois) ; dans les heures de veille par défaut (23 h - 5 h), il les attend. Le jour, rien ne change.
    // Tablette sur box : c'est quelqu'un qui vient de l'allumer, et « Bonjour » passe avant le Wi-Fi, même tard le soir.
    var surBox = !!chezPapote && window.PapoteBienvenue.attendSuivant(chezPapote);
    if ((!surBox && !veilleRecue && inHours(new Date().getHours() * 60 + new Date().getMinutes(), VEILLE_DEFAUT.de, VEILLE_DEFAUT.a)) || asleep || window.papotePaused || overlayPost || isShown('reminder-alert') || fenetreDessus()) {
      bonjourRetenuA = 0;
      bonjourRetard = setTimeout(bonjourSiDemande, 3000);
      return;
    }
    // Tout écran d'appel (visio, carte SIM, liste des personnes, fin d'appel) ou SOS en cours : il attend.
    if (ecranAppelOuvert() || sosActif()) {
      if (!bonjourRetenuA) bonjourRetenuA = Date.now();
      if (Date.now() - bonjourRetenuA > 10 * 60000) {
        bonjourRetenuA = 0;
        try { a.bonjourDit(); } catch (e) { }
        return;
      }
      bonjourRetard = setTimeout(bonjourSiDemande, 3000);
      return;
    }
    bonjourRetenuA = 0;
    bonjourEtat = 1;
    setTimeout(function () { bonjourMontre(true); }, chezPapote ? 1500 : 5000); // premier allumage : tout de suite, le prénom est connu
    bonjourMontre(false);
  }
  function bonjourMontre(force) {
    if (bonjourEtat !== 1 || !window.PapoteBienvenue) return;
    if (!force && !(familyName && prochesLus)) return;
    bonjourEtat = 2;
    // Filet (12/12) : « Bonjour » dure 6 s (bienvenue.js). Effacé par autre chose que sa propre fin, il ne finissait
    // jamais : il restait « ouvert » et retenait tous les envois, rappels et anniversaires jusqu'au redémarrage.
    clearTimeout(bonjourGarde);
    bonjourGarde = setTimeout(bonjourSurveille, 12000);
    hideBoot();
    var proches = [];
    for (var i = 0; i < people.length; i++) {
      if (people[i] && people[i].name) proches.push({ name: people[i].name, photo: faces[people[i].uid] || null });
    }
    // Nom du proche pas encore donné dans l'appli : la famille porte son nom d'attente (« Votre proche », serveur :
    // famille-preparee.js NOM_D_ATTENTE). Jamais « Bonjour Votre proche » : « Bienvenue sur Papote ».
    var nom = familyName || (chezPapote && chezPapote.nom) || '';
    if (nom === 'Votre proche') nom = '';
    var a = arrivee();
    // « Branchez la tablette » : seulement à l'arrivée, pas pour un « Redire Bonjour » des jours d'après.
    var brancher = !!chezPapote || a === -1 || (a > 0 && Date.now() - a < 10 * 60000);
    window.PapoteBienvenue.bonjour({ nom: nom, proches: proches, brancher: brancher, attend: function () { return !!chezPapote && window.PapoteBienvenue.attendSuivant(chezPapote); } }, function () {
      // Seulement le « Bonjour » encore à l'écran : pas celui qu'un appel a interrompu, ni celui que le filet a repris.
      if (bonjourEtat !== 2) return;
      clearTimeout(bonjourGarde);
      bonjourEtat = 3;
      try { android().bonjourDit(); } catch (e) { }
      if (chezPapote) { window.PapoteBienvenue.show(chezPapote); return; } // le serveur ne l'a pas encore dite arrivée
      window.PapoteBienvenue.hide();
      apresBonjour();
    });
  }
  // Ce qui attendait la fin de Bonjour vient tout de suite : le rappel, puis l'envoi, puis la carte d'anniversaire.
  function apresBonjour() {
    finArrivee();
    checkReminders();
    if (!overlayPost && overlayQueue.length && !envoiAttend()) nextOverlay();
    checkBirthdays();
  }
  // « Bonjour » n'a pas fini 12 s après son arrivée (6 s attendues) : quelque chose l'a effacé en route. Les envois
  // ne l'attendent plus. Pas vu jusqu'au bout : il est redit quand l'écran est libre, deux fois au plus, puis oublié
  // (jamais « Bonjour » en boucle).
  var bonjourGarde = null;
  var bonjourReprises = 0;
  // Tablette sur box : « Bonjour » attend « Commencer », et « Branchez la tablette » la prise, tant qu'ils sont à l'écran.
  function bonjourSurveille() {
    if (bonjourEtat === 2 && document.querySelector('.welcome:not([hidden]) .bonjour.sur-box, .welcome:not([hidden]) .a-brancher')) bonjourGarde = setTimeout(bonjourSurveille, 12000);
    else bonjourPerdu();
  }
  function bonjourPerdu() {
    if (bonjourEtat !== 2) return;
    try { android().logError('Bonjour effacé avant sa fin : les envois ne l\'attendent plus'); } catch (e) { }
    if (window.PapoteBienvenue && etatAvant === 'ok') window.PapoteBienvenue.hide();
    if (bonjourReprises < 2) {
      bonjourReprises++;
      bonjourEtat = 0;
      clearTimeout(bonjourRetard);
      bonjourRetard = setTimeout(bonjourSiDemande, 3000);
    } else {
      bonjourEtat = 3;
      try { android().bonjourDit(); } catch (e) { }
    }
    apresBonjour();
  }
  // « Bonjour » à l'écran (ou sur le point de l'être) : un envoi, un rappel ou la carte d'anniversaire attend sa fin
  // (6 s). Avant (5e passe, 10/12), ils s'ouvraient dessous, lus à voix haute en même temps que « Bonjour ».
  function bonjourOuvert() { return bonjourEtat === 1 || bonjourEtat === 2; }
  // Un appel sonne (ou la veille, « Redémarrer ? ») pendant « Bonjour » : Bonjour s'efface tout de suite et se tait.
  // La sonnerie restait cachée dessous jusqu'à 6 s, la voix parlait par-dessus (5e passe, 10/12). Pas compté comme dit
  // (Android le garde) : il revient quand l'écran est libre.
  function interrompreBonjour() {
    if (!bonjourOuvert()) return;
    bonjourEtat = 0;
    clearTimeout(bonjourGarde);
    if (window.PapoteBienvenue) window.PapoteBienvenue.hide();
    clearTimeout(bonjourRetard);
    bonjourRetard = setTimeout(bonjourSiDemande, 3000);
  }

  var bienvenueAttend = false;
  function finBienvenue() {
    if (!bienvenueAttend) return;
    bienvenueAttend = false;
    // Jamais en plein « Bonjour » (12/12) : la nuit (23 h - 5 h), « Bonjour » attend les heures de veille de la famille
    // et vient APRÈS que cette fermeture a été armée. Elle l'effaçait sans le finir (pas de bonjourDit) : il restait
    // « ouvert » et plus aucun envoi ne s'affichait, veille coupée ou réveil au toucher. « Bonjour » ferme lui-même
    // l'écran de bienvenue à sa fin. Le jour, il partait avant et la fermeture n'était jamais armée.
    if (bonjourOuvert()) return;
    if (window.PapoteBienvenue) window.PapoteBienvenue.hide();
  }

  // Dernière liste reçue d'Android : un envoi « Non » raté en grand doit entrer dans le diaporama tout de suite, sans
  // attendre la prochaine liste (qui ne vient que si quelque chose change).
  var dernierLot = null, rebatirPrevu = false;
  function rebatirDiaporama() {
    if (rebatirPrevu || !dernierLot) return;
    rebatirPrevu = true;
    setTimeout(function () { rebatirPrevu = false; if (dernierLot) onPosts(dernierLot); }, 0);
  }
  function onPosts(payload) {
    dernierLot = payload;
    hasData = true;
    if (bienvenueAttend) setTimeout(finBienvenue, 300);
    // On garde « vu » localement même si Firebase ne l'a pas encore enregistré.
    var seenBefore = {};
    for (var i = 0; i < posts.length; i++) if (posts[i].seen) seenBefore[posts[i].id] = true;
    posts = payload.posts || [];
    familyCode = payload.familyCode || '';
    familyName = payload.familyName || familyName;
    // « Bonjour » dans la voix Google (11/12) : fichier gardé sur la tablette, et le texte qu'il dit.
    bonjourVoix = payload.bonjourVoix || null;
    bonjourTexte = payload.bonjourTexte || '';
    bonjourMontre(false);
    setTextSize(payload.textSize);
    if (('perdue' in payload) && !!payload.perdue !== perdue) setPerdue(payload.perdue);
    setPaused(payload.subscription);
    setOptions(payload.options);
    setVeille(payload.veille);
    // La diapo affichée, pour la retrouver dans la nouvelle liste : un envoi qui arrive décale tout d'un cran.
    var affichee = isShown('view-photos') ? slides[photoIndex] : null;
    photos = [];
    slides = [];
    for (var j = 0; j < posts.length; j++) {
      if (seenBefore[posts[j].id]) posts[j].seen = true;
      // La voix d'un envoi arrive souvent après lui : on la note dès qu'elle est là.
      noteVoix(overlayText(posts[j]), posts[j].voice, posts[j].announce);
      // « Afficher dans son diaporama : Non » (Tanguy, 17/12) : montré en grand par la file des envois. Raté en grand
      // (fermé sans être vu, ou sauté, file trop longue) : il attend dans le diaporama seulement (pas sur l'accueil, ni
      // dans les jeux) jusqu'à être vu (touché dans le diaporama, ou visage vu pendant qu'il y passe : guetterVu), puis il n'est plus nulle part. Avant d'être
      // raté, il n'y entre pas : sinon le diaporama le compterait « vu » avant son affichage en grand. La diapo à l'écran
      // reste jusqu'à la suivante (rien ne saute sous ses yeux). Même choix que la relecture Fable du 17/12.
      var bonjour = posts[j].garder === false;
      var aLEcran = affichee && affichee.id === posts[j].id;
      if (bonjour && !aLEcran && (posts[j].seen || !(passes[posts[j].id] || dejaFerme(posts[j].id)))) continue;
      // Vidéo : dans le diaporama seulement, une fois vue (la première fois, elle arrive en grand).
      if (posts[j].video && !posts[j].image && (posts[j].seen || passes[posts[j].id] || dejaFerme(posts[j].id))) { slides.push(posts[j]); continue; }
      if (!posts[j].image) continue;
      // Envoi de plusieurs photos : chacune a sa place dans la galerie, avec le même mot.
      var extra = posts[j].images || [];
      posts[j].part = 1;
      posts[j].parts = extra.length + 1;
      if (!bonjour) photos.push(posts[j]);
      slides.push(posts[j]);
      for (var k = 0; k < extra.length; k++) {
        var copy = {};
        for (var key in posts[j]) if (posts[j].hasOwnProperty(key)) copy[key] = posts[j][key];
        copy.image = extra[k];
        copy.part = k + 2;
        if (!bonjour) photos.push(copy);
        slides.push(copy);
      }
    }
    if (isShown('view-setup')) showView('view-home');
    setBackdrops();
    renderFrame();
    bootPret('envois');
    renderBadges();
    if (isShown('view-photos')) {
      if (slides.length) {
        // Pas de nouveau rendu si la même chose est affichée : une vidéo en cours continue. La diapo affichée est
        // retrouvée dans la nouvelle liste : avant, un envoi arrivé pendant une vidéo la décalait d'un cran, et le
        // diaporama changeait de diapo sous l'envoi (Tanguy, 11/12).
        var meme = -1;
        for (var q = 0; affichee && q < slides.length && meme < 0; q++) {
          if (slides[q].id === affichee.id && (slides[q].image || null) === (affichee.image || null)) meme = q;
        }
        if (meme >= 0) photoIndex = meme;
        else { photoIndex = Math.min(photoIndex, slides.length - 1); renderPhoto(); }
      } else {
        showView('view-home');
      }
    }
    oublierEffaces();
    queueUnseen();
    setTimeout(empreintePhotos, 3000); // jeux des paires : photos en double reconnues (après l'affichage)
  }

  // ---------- Rappels : en grand un peu avant, puis à l'heure ----------

  var reminders = [];
  var EARLY_MIN = 15;            // annonce « Dans 15 minutes » (sauf avanceMin réglé par la famille)
  var REMINDER_WINDOW_MIN = 60;  // passé 1 heure, un rappel manqué n'est plus montré
  // Un rappel compte plus qu'une photo : pas vu, il revient une fois, 15 minutes après. Avec l'annonce
  // « Dans 15 minutes », 3 sonneries au plus (Tanguy, 11/12 : « que 3 pour tous » ; avant, une relance de plus à
  // 30 minutes, 4 en tout). Chaque essai dure la durée d'affichage réglée par la famille et sonne une fois
  // (Tanguy, 19/11 ; avant : affiché 1 heure, le son rejoué toutes les 5 minutes, 12 fois).
  var ESSAIS_MAX = 2;
  var ESSAI_TOUTES_MIN = 15;
  var alerting = null;           // { r, key, early }
  // Rappels confirmés (handled) et annonces « bientôt » déjà vues (announced) : id|date -> true.
  // Gardés dans la page (localStorage) : après un rechargement, un rappel déjà fermé ne revient pas.
  var handled = loadMarks('papote.rappelsFaits');
  var announced = loadMarks('papote.rappelsAnnonces');
  // Essais déjà faits à l'heure du rappel : id|date -> { n: combien, a: minute du dernier }.
  var essais = loadMarks('papote.rappelsEssais');

  function loadMarks(name) {
    try { return JSON.parse(localStorage.getItem(name)) || {}; } catch (e) { return {}; }
  }

  function saveMarks() {
    // Seuls les jours récents servent : les plus anciens sont oubliés.
    var limit = dateKey(new Date(Date.now() - 2 * 86400000));
    [handled, announced, essais].forEach(function (m) {
      Object.keys(m).forEach(function (k) { if (k.split('|').pop() < limit) delete m[k]; });
    });
    try {
      localStorage.setItem('papote.rappelsFaits', JSON.stringify(handled));
      localStorage.setItem('papote.rappelsAnnonces', JSON.stringify(announced));
      localStorage.setItem('papote.rappelsEssais', JSON.stringify(essais));
    } catch (e) { /* sans stockage : comme avant */ }
  }

  function dateKey(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function minutesOf(time) {
    var parts = (time || '00:00').split(':');
    return Number(parts[0]) * 60 + Number(parts[1]);
  }

  // Avance de l'annonce choisie par la famille (0 : rien avant l'heure), 4 h au plus.
  function earlyMin(r) {
    var m = typeof r.avanceMin === 'number' ? r.avanceMin : EARLY_MIN;
    return Math.max(0, Math.min(240, m));
  }

  function happensOn(r, d) {
    var key = dateKey(d);
    // Dates « AAAA-MM-JJ » : la comparaison de textes suit l'ordre des jours.
    if (r.finLe && key > r.finLe) return false;          // rappel terminé
    if (r.enPauseJusquau && key <= r.enPauseJusquau) return false; // en pause
    if (r.repeat === 'daily') return true;
    if (r.repeat === 'weekly') return r.days.indexOf(d.getDay()) >= 0;
    return r.date === key;
  }

  // Une marque (« vu », « annonce passée », « déjà montré ») vaut pour l'heure où elle a été posée : si la famille déplace
  // le rappel plus tard le même jour, il sonne à sa nouvelle heure (relecture du 30/12 : il ne sonnait plus du tout).
  // `true` : vaut pour toute la journée (médicament confirmé : jamais deux prises ; marques d'une version d'avant).
  function marqueVaut(marque, r) {
    return !!marque && (typeof marque !== 'string' || minutesOf(r.time) <= minutesOf(marque));
  }

  function isDone(r, key) {
    var marque = handled[r.id + '|' + key];
    if (typeof marque === 'string') return marqueVaut(marque, r);
    return !!marque || !!(r.lastAck && r.lastAck.indexOf(key) === 0);
  }

  function essaisDe(r, key) {
    var e = essais[r.id + '|' + key];
    return e && (!e.h || marqueVaut(e.h, r)) ? e : null;
  }

  function kindIcon(kind) {
    return ICONS[kind === 'medicament' ? 'pill' : kind === 'rdv' ? 'doctor' : 'pin'];
  }

  // « 5 minutes », « 1 heure », « 1 h 30 » : l'attente avant un rappel annoncé en avance.
  function inLabel(min) {
    if (min < 60) return min + ' minute' + (min > 1 ? 's' : '');
    var h = Math.floor(min / 60), m = min % 60;
    return m ? h + ' h ' + pad(m) : h + ' heure' + (h > 1 ? 's' : '');
  }

  function timeLabel(time) {
    var m = minutesOf(time);
    return Math.floor(m / 60) + 'h' + pad(m % 60);
  }

  // ---------- Rendez-vous proche : affiché à la place de la photo ----------

  function upcomingRdv() {
    var now = new Date();
    var nowMin = now.getHours() * 60 + now.getMinutes();
    var key = dateKey(now);
    var next = null;
    for (var i = 0; i < reminders.length; i++) {
      var r = reminders[i];
      if (r.kind !== 'rdv' || !happensOn(r, now) || isDone(r, key)) continue;
      var delta = minutesOf(r.time) - nowMin;
      // Rendez-vous seulement, dans la demi-heure (Tanguy, 26/10 : une heure sans photos, c'était trop).
      if (delta >= 0 && delta <= 30 && (!next || delta < next.delta)) next = { r: r, delta: delta };
    }
    return next;
  }

  function showRdv(next) {
    var el = $('frame-rdv');
    if (!el) {
      el = document.createElement('div');
      el.id = 'frame-rdv';
      el.className = 'frame-rdv';
      el.innerHTML = '<span class="rdv-icon"></span><p class="rdv-when"></p>' +
        '<p class="rdv-title"></p><p class="rdv-in"></p>';
      $('home-frame').appendChild(el);
    }
    show(el, !!next);
    if (!next) return;
    el.querySelector('.rdv-icon').innerHTML = kindIcon('rdv');
    el.querySelector('.rdv-when').textContent = 'Rendez-vous à ' + timeLabel(next.r.time);
    el.querySelector('.rdv-title').textContent = next.r.title;
    // Un titre très long était coupé en bas du cadre : il rapetisse pour tenir en entier.
    el.querySelector('.rdv-title').style.fontSize = '';
    setTimeout(function () { ajusterTexte(el.querySelector('.rdv-title')); }, 0);
    el.querySelector('.rdv-in').textContent = next.delta === 0 ? "C'est maintenant"
      : 'Dans ' + next.delta + ' minute' + (next.delta > 1 ? 's' : '');
  }

  // ---------- Prochain rappel du jour, sous la météo de l'accueil ----------

  function showNextReminder(items, nowMin, key) {
    var el = $('home-next');
    if (!el) {
      el = document.createElement('div');
      el.id = 'home-next';
      el.className = 'home-next';
      el.innerHTML = '<span class="next-icon"></span><div><p class="next-when"></p><p class="next-title"></p></div>';
      $('weather').parentNode.appendChild(el);
    }
    var next = null;
    for (var i = 0; i < items.length; i++) {
      if (isDone(items[i], key) || minutesOf(items[i].time) < nowMin) continue;
      next = items[i];
      break;
    }
    show(el, !!next && options.rappelsAccueil !== false);
    if (!next) return;
    el.querySelector('.next-icon').innerHTML = kindIcon(next.kind);
    el.querySelector('.next-when').textContent = (next.kind === 'rdv' ? 'Rendez-vous à ' : 'Tout à l\'heure, à ') + timeLabel(next.time);
    el.querySelector('.next-title').textContent = next.title;
  }

  function checkReminders() {
    if (chezPapote) return;
    if (isShown('view-home')) renderFrame();
    if (!heureSure()) return; // horloge pas à l'heure : pas de rappel au mauvais moment
    var now = new Date();
    var nowMin = now.getHours() * 60 + now.getMinutes();
    var key = dateKey(now);
    // Pendant un appel : pas de rappel par-dessus, ni de son. Il revient à la fin de l'appel. Pareil pendant
    // « Qui voulez-vous appeler ? » ou le décompte du SOS (il s'ouvrait dessous, caché) : il vient à leur fermeture.
    // « Redémarrer la tablette ? » ouverte par-dessus : pareil (le rappel était lu et compté « vu » dessous).
    // Abonnement en pause ou tablette verrouillée : l'écran de pause couvre tout ; le rappel sonnait, était lu à voix
    // haute et compté « vu » dessous, sans que Mamie le voie (3e passe, 10/12). Il reprend à la fin de la pause.
    // Rappel supprimé (ou plus prévu aujourd'hui) par la famille pendant qu'il est ouvert ou mis de côté : il s'en va.
    // Avant (4e passe, 10/12), mis de côté par un appel, il revenait après, alors que la famille l'avait effacé.
    if (alerting) {
      var frais = null;
      for (var f = 0; f < reminders.length; f++) if (reminders[f].id === alerting.r.id) frais = reminders[f];
      if (!frais || !happensOn(frais, now)) {
        if (alerting.hidden) alerting = null; else closeReminder();
      } else if (frais.time !== alerting.r.time && minutesOf(frais.time) > nowMin) {
        // Déplacé plus tard par la famille pendant qu'il est ouvert ou mis de côté : il revient à sa nouvelle heure.
        if (alerting.hidden) alerting = null; else closeReminder();
      }
    }
    // « Bonjour » à l'écran : le rappel attend sa fin (6 s), il ne sonne pas dessous (5e passe, 10/12).
    if (bonjourOuvert()) return;
    if (ecranAppelOuvert() || redemarrerOuvert() || verifOuvert() || connexionOuverte() || window.papotePaused) {
      if (alerting && !alerting.hidden) {
        unwatchSeen('reminder');
        stopSpeaking(); // sa lecture à voix haute se tait aussi
        show($('reminder-alert'), false);
        alerting.hidden = true;
      }
      return;
    }
    // Une vidéo ou un vocal de la famille se joue : le rappel attend sa fin (voiceEnded relance checkReminders).
    if (!alerting && envoiSeJoue()) return;
    if (alerting && alerting.hidden) {
      if (envoiSeJoue()) return;
      var waiting = alerting;
      alerting = null;
      // Coupé par un appel : il revient pour une durée entière, sans compter un essai de plus.
      if (!isDone(waiting.r, waiting.key)) openReminder(waiting.r, waiting.key, nowMin, waiting.early && nowMin < minutesOf(waiting.r.time), !waiting.early);
      return;
    }
    var items = [];
    for (var i = 0; i < reminders.length; i++) if (happensOn(reminders[i], now)) items.push(reminders[i]);
    items.sort(function (a, b) { return minutesOf(a.time) - minutesOf(b.time); });
    showNextReminder(items, nowMin, key);

    if (alerting) {
      var late = nowMin - minutesOf(alerting.r.time);
      if (isDone(alerting.r, alerting.key) || late > REMINDER_WINDOW_MIN + callMinutesSince(alerting.key, minutesOf(alerting.r.time))) {
        closeReminder();
      } else if (alerting.early && late >= 0) {
        openReminder(alerting.r, key, nowMin, false); // l'annonce devient « C'est l'heure ! »
      } else if (alerting.early) {
        // Annonce longtemps à l'avance (avanceMin) : le « Dans… » suit l'heure.
        $('reminder-when').textContent = 'Dans ' + inLabel(-late);
      }
      return;
    }
    for (var j = 0; j < items.length; j++) {
      var r = items[j];
      var delta = minutesOf(r.time) - nowMin;
      if (isDone(r, key)) continue;
      // Son heure était passée avant l'arrivée : il ne s'ouvre pas. Un rappel de plus tard sonne à son heure, sans l'annonce
      // si elle aurait déjà dû venir (il est écrit sous la météo).
      if (avantArrivee(minutesOf(r.time))) continue;
      if (delta <= 0 && -delta <= REMINDER_WINDOW_MIN + callMinutesSince(key, minutesOf(r.time))) {
        // Déjà montré sans être vu : il revient 15 minutes après, une seule fois (ESSAIS_MAX).
        var e = essaisDe(r, key);
        // Rappel encore à l'écran quand Papote s'est relancé (mise à jour, redémarrage) : il revient tout de suite, sans
        // compter un essai de plus (journée de Mamie rejouée, 10/12 : il attendait 15 minutes).
        var coupe = !!(e && e.ouvert);
        if (e && !coupe && (e.n >= ESSAIS_MAX || nowMin - e.a < ESSAI_TOUTES_MIN)) continue;
        openReminder(r, key, nowMin, false, coupe);
        return;
      }
      if (delta > 0 && delta <= earlyMin(r) && !marqueVaut(announced[r.id + '|' + key], r) && !avantArrivee(minutesOf(r.time) - earlyMin(r))) { openReminder(r, key, nowMin, true); return; }
    }
  }

  function openReminder(r, key, nowMin, early, reprise) {
    // Un envoi affiché passe sous le rappel : il est mis de côté (ni lu, ni « vu », ni lu à voix haute) et revient
    // après le rappel, comme pour un appel.
    closeOverlayForCall();
    alerting = { r: r, key: key, early: early };
    if (!early && !reprise) {
      var fait = essaisDe(r, key);
      essais[r.id + '|' + key] = { n: (fait ? fait.n : 0) + 1, a: nowMin, ouvert: true, h: r.time };
      saveMarks();
    }
    var delta = minutesOf(r.time) - nowMin;
    $('reminder-when').textContent = early ? 'Dans ' + inLabel(delta) : "C'est l'heure !";
    $('reminder-icon').innerHTML = '<span class="icon">' + kindIcon(r.kind) + '</span>';
    $('reminder-title').textContent = r.title;
    $('reminder-title').className = 'ln-text ' + sizeClass(r.title);
    // Un rappel très long (120 caractères) sortait de sa carte et passait sous les boutons : il rapetisse pour tenir.
    $('reminder-title').style.fontSize = '';
    setTimeout(function () { ajusterTexte($('reminder-title'), true); }, 0);
    $('reminder-time').textContent = (r.kind === 'rdv' ? 'Rendez-vous à ' : 'À ') + timeLabel(r.time);
    // Une coche devant le texte, à la taille du haut-parleur d'« Écouter » : le bouton se reconnaît sans lire
    // (Tanguy, 21/11 : Lucienne, qui ne lit pas, le touchait au hasard).
    $('reminder-done').innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.5l5 5L19.5 7"/></svg><span></span>';
    // Même bouton à l'annonce « Dans 15 minutes » qu'à l'heure : le toucher vaut fait (Tanguy, 11/12).
    $('reminder-done').lastChild.textContent = r.kind === 'rdv' ? "J'ai bien noté" : "C'est fait";
    laisserPlace();
    show($('reminder-alert'), true);
    apparu('reminder');
    couvrirVideoDiaporama();
    // La nuit, le rappel sonne quand même, doucement : l'écran se rallume le temps du rappel.
    if (asleep && android() && android().setSleep) { reveilRappel = true; android().setSleep(false); }
    noteVoix(r.title, r.voice);
    showListenButtons();
    if (android()) android().alert();
    // Visage vu : la famille voit « vu » ; sans « C'est fait », le rappel se ferme sans dire que c'est fait.
    watchSeen('reminder', function () {
      if (!alerting || alerting.r !== r) return;
      var now = new Date();
      if (android() && android().seenReminder) android().seenReminder(r.id, dateKey(now) + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes()));
      speakOnce('rappel|' + r.id + '|' + key + (alerting.early ? '|avant' : ''), r.title);
    }, function () {
      if (!alerting) return;
      var id = alerting.r.id + '|' + alerting.key;
      if (alerting.early) announced[id] = alerting.r.time; else handled[id] = alerting.r.time;
      saveMarks();
      closeReminder();
      setTimeout(checkReminders, 500);
    }, function () {
      // Personne pendant la durée d'affichage : il se ferme sans être « vu » ni « fait ». L'annonce
      // « Dans… » ne passe qu'une fois ; à l'heure, il reviendra (voir ESSAIS_MAX).
      if (!alerting || alerting.r !== r) return;
      if (alerting.early) { announced[alerting.r.id + '|' + alerting.key] = alerting.r.time; saveMarks(); }
      closeReminder();
      setTimeout(checkReminders, 500);
    }, function () { return speech !== 'idle'; });
  }

  function closeReminder() {
    unwatchSeen('reminder');
    var ferme = alerting && essais[alerting.r.id + '|' + alerting.key];
    if (ferme && ferme.ouvert) { delete ferme.ouvert; saveMarks(); }
    alerting = null;
    show($('reminder-alert'), false);
    // Rappel de nuit fini : l'écran repart dans le noir.
    if (reveilRappel) { reveilRappel = false; if (asleep && android() && android().setSleep) android().setSleep(true); }
  }
  var reveilRappel = false;

  function confirmReminder() {
    if (!alerting) return;
    var id = alerting.r.id + '|' + alerting.key;
    // « C'est fait » dès l'annonce « Dans 15 minutes » : c'est fait pour aujourd'hui, il ne sonne plus à l'heure ni
    // ensuite, et la famille le voit comme à l'heure (Tanguy, 11/12 : « ça sert à rien de rappeler à nouveau »).
    var now = new Date();
    if (alerting.early) announced[id] = alerting.r.time;
    // Un rendez-vous noté puis repoussé par la famille est annoncé à sa nouvelle heure ; un médicament pris, jamais.
    handled[id] = alerting.r.kind === 'rdv' ? alerting.r.time : true;
    if (android()) android().ackReminder(alerting.r.id, dateKey(now) + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes()));
    saveMarks();
    closeReminder();
    setTimeout(checkReminders, 500);
  }

  // ---------- Photos de profil ----------

  var faces = {};

  function faceOf(p) {
    return (p && p.authorUid && faces[p.authorUid]) || null;
  }

  // Le visage en rond devant le texte ; sans photo de profil, le texte seul.
  function signWithFace(el, p, text) {
    while (el.firstChild) el.removeChild(el.firstChild);
    var face = faceOf(p);
    if (face) {
      var img = document.createElement('img');
      img.className = 'sign-face';
      img.setAttribute('src', face);
      img.setAttribute('alt', '');
      el.appendChild(img);
    }
    var span = document.createElement('span');
    span.className = 'sign-text';
    span.textContent = text;
    el.appendChild(span);
  }

  // ---------- Anniversaires ----------
  // Le jour même : un bandeau sur l'accueil toute la journée, et une fois en plein écran.

  var birthdays = [];
  var bdayQueue = [];
  var bdayShown = {};

  // Un 29 février se fête le 28 février les années sans 29 (passe « dates », 09/12 : avant, jamais montré ces
  // années-là). Même règle que l'appli des proches (web/js/agenda.js, dateAnniv).
  function estAnniv(b, d) {
    var sans29 = new Date(d.getFullYear(), 1, 29).getMonth() !== 1;
    if (b.month === 2 && b.day === 29 && sans29) return d.getMonth() === 1 && d.getDate() === 28;
    return b.day === d.getDate() && b.month === d.getMonth() + 1;
  }

  function todaysBirthdays() {
    var now = new Date();
    var out = [];
    // Son anniversaire déjà ajouté dans la liste avant le 21/12 (même nom) : seulement « Joyeux anniversaire ! ».
    var soi = '';
    for (var j = 0; j < birthdays.length; j++) if (birthdays[j].soi) soi = String(birthdays[j].name || '').toLowerCase();
    for (var i = 0; i < birthdays.length; i++) {
      var b = birthdays[i];
      if (!b.soi && soi && String(b.name || '').toLowerCase() === soi) continue;
      if ((b.name || b.soi) && estAnniv(b, now)) out.push(b);
    }
    return out;
  }

  // « de Léa », « d'Anne »
  function deName(name) {
    return (/^[aeiouyhàâäéèêëîïôöùûü]/i.test(name) ? "d'" : 'de ') + name;
  }

  function ageLabel(b) {
    if (!b.year) return '';
    var age = new Date().getFullYear() - b.year;
    return age > 0 ? age + (age > 1 ? ' ans' : ' an') + " aujourd'hui" : '';
  }

  function dayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  function alreadyShown(b) {
    var key = 'bday-' + dayKey() + '-' + b.id;
    if (bdayShown[key]) return true;
    try { return window.localStorage.getItem(key) === '1'; } catch (e) { return false; }
  }

  function markShown(b) {
    var key = 'bday-' + dayKey() + '-' + b.id;
    bdayShown[key] = true;
    try {
      // Les marques des jours passés sont effacées : sinon une de plus par anniversaire, à vie.
      var prefixe = 'bday-' + dayKey() + '-';
      for (var i = window.localStorage.length - 1; i >= 0; i--) {
        var k = window.localStorage.key(i);
        if (k && k.indexOf('bday-') === 0 && k.indexOf(prefixe) !== 0) window.localStorage.removeItem(k);
      }
      window.localStorage.setItem(key, '1');
    } catch (e) { /* tant pis */ }
  }

  function renderBirthdayBanner() {
    var today = heureSure() ? todaysBirthdays() : [];
    var el = $('bday-banner');
    if (!today.length) { show(el, false); return; }
    // Court (Tanguy, 26/10) : le grand écran l'a déjà annoncé le matin.
    // Chaque prénom reste d'un bloc : « Marie-Christine » ne se coupe jamais au tiret.
    var t = $('bday-banner-text');
    // Son propre anniversaire (b.soi, 21/12) : « Joyeux anniversaire ! » en tête, les autres ensuite.
    var autres = [];
    var soi = false;
    for (var j = 0; j < today.length; j++) { if (today[j].soi) soi = true; else autres.push(today[j]); }
    t.textContent = soi ? 'Joyeux anniversaire !' + (autres.length ? ' ' : '') : '';
    if (autres.length) t.appendChild(document.createTextNode('Anniversaire '));
    for (var i = 0; i < autres.length; i++) {
      if (i) t.appendChild(document.createTextNode(' et '));
      t.appendChild(el2('span', 'nom-entier', deName(autres[i].name)));
    }
    show(el, true);
    // Deux prénoms longs le même jour (« d'Anne-Sophie-Charlotte ») sortaient du bandeau : le texte rapetisse
    // jusqu'à tenir dedans. Les prénoms courants gardent leur taille.
    t.style.fontSize = '';
    var taille = parseFloat(getComputedStyle(t).fontSize);
    for (var k = 0; k < 8 && taille && t.clientWidth && t.scrollWidth > t.clientWidth + 1; k++) {
      taille *= 0.93;
      t.style.fontSize = taille + 'px';
    }
  }

  function checkBirthdays() {
    if (chezPapote) return;
    renderBirthdayBanner();
    majAccueil();
    if (isShown('bday-alert') || asleep || !heureSure() || window.papotePaused) return;
    // Le grand écran d'anniversaire attend 9 h (pas au réveil de la tablette, à 7 h).
    if (new Date().getHours() < 9) return;
    // Arrivée ce jour-là après 9 h : pas de grand écran, le bandeau de l'accueil le dit (et l'ouvre si on le touche).
    if (avantArrivee(9 * 60) && dateKey(new Date(arrivee())) === dateKey(new Date())) return;
    // Tout écran d'appel (« Qui voulez-vous appeler ? », décompte du SOS, appel par la carte SIM) : elle attend sa fermeture
    // (avant, seuls les appels vidéo étaient vus, et elle s'ouvrait cachée dessous : 3e passe, 10/12).
    if (isShown('overlay') || isShown('reminder-alert') || ecranAppelOuvert() || redemarrerOuvert() || connexionOuverte() || bonjourOuvert()) return;
    var today = todaysBirthdays();
    for (var i = 0; i < today.length; i++) {
      if (alreadyShown(today[i])) continue;
      montrerAnniversaire(today[i]);
      return;
    }
  }

  // Le grand écran d'anniversaire de b (au matin, ou rouvert en touchant le bandeau de l'accueil).
  function montrerAnniversaire(b, rouvert) {
    {
      // Son propre anniversaire (b.soi, Tanguy 21/12) : « Toute la famille vous souhaite un joyeux anniversaire ! », jamais « c'est l'anniversaire de Mamie Emma ».
      if (b.soi) $('bday-alert').classList.add('soi'); else $('bday-alert').classList.remove('soi');
      // Son anniversaire : « Toute la famille vous souhaite » en petit et en rose (au-dessus, tablette.css),
      // « un joyeux anniversaire ! » en grand ; la voix dit la phrase entière.
      var phrase = b.soi ? 'Toute la famille vous souhaite un joyeux anniversaire !' : null;
      $('bday-text').textContent = b.soi ? 'un joyeux anniversaire !' : "Aujourd'hui, c'est l'anniversaire " + deName(b.name) + ' !';
      // Prénom long (« Marie-Françoise ») : le texte passait sur 3 lignes et la carte recouvrait « OK » (revue mesurée, 24/11).
      $('bday-text').className = 'ln-text ' + (!b.soi && $('bday-text').textContent.length > 48 ? 'size-m' : 'size-l');
      // Son anniversaire à elle : pas d'âge sur sa carte (Tanguy, 21/12 : « pas nécessaire »).
      $('bday-age').textContent = b.soi ? 'Toute la famille vous souhaite' : ageLabel(b);
      show($('bday-age'), b.soi || !!ageLabel(b));
      $('bday-alert').setAttribute('data-id', b.id);
      var uid = b.soi ? null : proche(b);
      var bf = $('bday-face');
      // Photo de l'anniversaire ajoutée dans l'app (data URL), sinon le visage du proche, sinon le gâteau seul.
      var mid = String(b.id || '').indexOf('membre-') === 0 ? String(b.id).slice(7) : null;
      var photo = typeof b.photo === 'string' && b.photo.indexOf('data:image/') === 0 ? b.photo : (mid && faces[mid]) || null;
      if (photo && !b.soi) { bf.setAttribute('src', photo); show(bf, true); } else show(bf, false);
      // Prénom très long : « Appeler » seul (la carte dit déjà de qui c'est l'anniversaire), sinon le bouton sortait de l'écran.
      if (uid) $('bday-call').textContent = String(b.name || '').length > 16 ? 'Appeler' : 'Appeler ' + b.name;
      show($('bday-call'), !!uid);
      bdayQueue = [b];
      laisserPlace();
      show($('bday-alert'), true);
      apparu('bday');
      attendreFinAnniversaire();
      couvrirVideoDiaporama();
      direAnniversaire(b, phrase || $('bday-text').textContent, rouvert);
      // Prénom très long : le texte rapetisse pour que la carte ne passe pas sur les boutons.
      $('bday-text').style.fontSize = '';
      setTimeout(function () { ajusterTexte($('bday-text'), true); }, 0);
    }
  }

  // Toucher le bandeau « Anniversaire de Léo » de l'accueil rouvre la carte, avec « Appeler Léo » (journée de Mamie
  // rejouée, 10/12 : le toucher ne faisait rien, contre la règle « tout toucher a un effet visible »). Plusieurs
  // anniversaires le même jour : chaque toucher montre le suivant.
  var bdayRouvert = -1;
  function rouvrirAnniversaire(e) {
    if (e) e.stopPropagation();
    var today = heureSure() ? todaysBirthdays() : [];
    if (!today.length || isShown('bday-alert') || asleep) return;
    if (isShown('overlay') || isShown('reminder-alert') || inCall()) return;
    bdayRouvert = (bdayRouvert + 1) % today.length;
    montrerAnniversaire(today[bdayRouvert], true);
  }

  // La carte se dit à voix haute (Tanguy, 11/12 : elle apparaissait sans aucun bruit) : une fois par jour toute seule,
  // et de nouveau quand Mamie la rouvre depuis le bandeau. La voix Google préparée par le serveur n'est prise que si
  // elle dit exactement la phrase affichée (prénom changé entre-temps : voix d'Android). Lecture éteinte par la
  // famille : rien.
  function direAnniversaire(b, texte, rouvert) {
    if (typeof b.voix === 'string' && b.voix && b.voixTexte === texte) noteVoix(texte, b.voix);
    if (!rouvert) { speakOnce('anniv|' + b.id + '|' + dateKey(new Date()), texte); return; }
    if (!options.lecture) return;
    stopSpeaking();
    sayAloud(texte);
  }

  // Uid du proche dont c'est l'anniversaire, s'il fait partie de la famille et peut être appelé.
  function proche(b) {
    var id = String((b && b.id) || '');
    if (id.indexOf('membre-') !== 0) return null;
    var uid = id.slice(7);
    for (var i = 0; i < people.length; i++) if (people[i].uid === uid) return uid;
    return null;
  }

  // La carte d'anniversaire n'avait pas de fin à elle (4e passe, 10/12) : Mamie absente à 9 h, elle restait 7 minutes,
  // les envois de la famille attendaient derrière, puis le filet la fermait en envoyant une alerte URGENTE « fenêtre
  // restée ouverte » à chaque anniversaire. Elle se ferme maintenant seule après la durée d'affichage réglée par la
  // famille (comme un envoi), repartie de zéro à chaque toucher ; le bandeau de l'accueil la rouvre.
  var bdayFin = null;
  function attendreFinAnniversaire() {
    clearTimeout(bdayFin);
    bdayFin = setTimeout(function () { if (isShown('bday-alert')) closeBirthday(); }, dureeAffichageMs());
  }
  document.addEventListener('pointerdown', function () { if ($('bday-alert') && isShown('bday-alert')) attendreFinAnniversaire(); }, true);

  function closeBirthday() {
    clearTimeout(bdayFin);
    if (isShown('bday-alert')) stopSpeaking(); // « OK » pendant la phrase : elle s'arrête avec la carte
    if (bdayQueue.length) markShown(bdayQueue[0]);
    bdayQueue = [];
    show($('bday-alert'), false);
    checkBirthdays();
  }

  // Plus d'internet depuis une minute (et pas de carte SIM qui prend le relais) : à la place de la
  // photo de l'accueil, une carte « Pas d'internet » avec un grand bouton pour régler le wifi.
  // Elle reste tant que la tablette n'est pas reconnectée. Tablette à carte SIM (sans wifi) : le
  // réseau mobile ne répond plus (pas de réseau, forfait épuisé) ; le texte le dit, sans bouton wifi.
  // C'est la seule indication : pas de phrase en plus sous l'heure.
  var offlineSince = 0;
  var dejaEnLigne = false;   // internet vu depuis le démarrage de la page
  var internetVu = true;     // dernier état connu d'internet (Android)

  // Redémarrage sans aucun réseau : l'heure est inconnue, ni météo ni appel par internet. Le bloc de gauche
  // devient une seule carte calme, les photos restent à droite ; tout revient seul dès que le réseau ou
  // l'heure reviennent (Tanguy, 04/11). Le bouton SOS reste au-dessus de la carte (A47, tablette.css) :
  // il attend le réseau téléphonique s'il le faut.
  var carteSansReseau = null;
  function majSansReseau() {
    var sans = !internetVu && !heureSure();
    if (sans && !carteSansReseau) {
      carteSansReseau = document.createElement('div');
      carteSansReseau.className = 'sans-reseau';
      // Mêmes mots que l'écran du premier allumage (bienvenue.js, 09/12) : un seul conseil, la fenêtre.
      carteSansReseau.innerHTML = '<p class="sans-reseau-titre">Je cherche le réseau…</p>' +
        '<p class="sans-reseau-texte">Posez la tablette près d’une fenêtre. Elle continue de chercher toute seule.</p>';
      var gauche = document.querySelector('#view-home .home-left');
      if (gauche) gauche.appendChild(carteSansReseau);
    }
    document.body.classList.toggle('sans-reseau-actif', sans);
    majAccueil();
  }
  var wifiCard = null;
  var wifiAutoOpened = false;
  function checkConnection() {
    if (!android() || !android().wifiStatus) return;
    var st = {};
    try { st = JSON.parse(android().wifiStatus()); } catch (e) { return; }
    var now = Date.now();
    internetVu = !!st.internet;
    majSansReseau();
    if (st.internet) { offlineSince = 0; dejaEnLigne = true; }
    else if (!offlineSince) offlineSince = now;
    if (st.internet && appelsKo) rechargerPourLesAppels();
    // Une coupure en cours de route attend une minute (la box qui redémarre) ; au démarrage sans
    // internet, la carte vient vite (Tanguy, 01/11 : elle n'arrivait qu'au bout d'une minute et demie).
    var showIt = offlineSince && now - offlineSince > (dejaEnLigne ? 60000 : 10000) && !st.mobile;
    // Tablette qui démarre sans internet ni données de la famille (par exemple une tablette de
    // remplacement arrivée chez le client) : l'écran du wifi s'ouvre tout de suite, une fois.
    if (!st.internet && !st.mobile && !hasData && !wifiAutoOpened && window.PapoteBienvenue) {
      wifiAutoOpened = true;
      // Reliée à sa famille, mais sans aucun envoi encore : l'écran se ferme comme les autres au bout de 3 minutes, sinon
      // il retenait les rappels et cachait le SOS tant que la box restait éteinte (vérification du 30/12 soir).
      window.PapoteBienvenue.openWifi(!people.length && !reminders.length);
    }
    // Une petite étiquette « Pas d'internet » sur la photo, comme « Tablette débranchée » : Mamie garde
    // ses photos et le diaporama (Tanguy, 02/11). Sur une tablette à wifi, la toucher ouvre le wifi.
    if (!wifiCard) {
      if (!showIt) return;
      wifiCard = document.createElement('div');
      wifiCard.className = 'power-banner net-banner';
      wifiCard.innerHTML = '<svg class="power-plug" viewBox="0 0 24 24" aria-hidden="true">' +
        '<path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0M3 3l18 18" fill="none" ' +
        'stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>' +
        '<span>Pas de connexion</span>' +
        '<svg class="net-fleche" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4l8 8-8 8" fill="none" ' +
        'stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      on(wifiCard, 'click', function (e) {
        e.stopPropagation();
        // Tablette à carte SIM : « Que faire ? » (la carte SIM d'abord, le Wi-Fi en secours, Tanguy 19/12).
        // Tablette sans carte SIM : l'écran du Wi-Fi, comme avant.
        if (wifiCard.papoteSim) ouvrirSansConnexion();
        else if (window.PapoteBienvenue) window.PapoteBienvenue.openWifi();
      });
      $('view-home').appendChild(wifiCard);
    }
    if (showIt) wifiCard.papoteSim = !!st.sim;
    if (!showIt) fermerSansConnexion();
    // Carte SIM bloquée par un code (le kiosque cache la demande d'Android) : dit simplement, pour le
    // proche qui passe ; Papote et la famille sont prévenus par la fiche de la tablette (T-003, 13/11).
    var texteNet = st.simBloquee ? 'Pas de connexion : carte SIM à vérifier' : 'Pas de connexion';
    var span = wifiCard.querySelector('span');
    if (span && span.textContent !== texteNet) span.textContent = texteNet;
    show(wifiCard, !!showIt);
    placerBandeaux();
  }

  // Bulle « Pas de connexion » touchée (ap15, Tanguy 19/12) : ce qu'elle peut faire, sans technique. La carte SIM est
  // le cas normal : près d'une fenêtre, elle capte mieux ; le Wi-Fi n'est qu'un secours, en petit, pour un proche
  // de passage. Se ferme seule quand la connexion revient, ou au bout de 2 minutes sans toucher.
  var sansConnexion = null, sansConnexionTimer = null;
  var SANS_CONNEXION_MS = 2 * 60000;
  function ouvrirSansConnexion() {
    fermerSansConnexion();
    sansConnexion = document.createElement('div');
    sansConnexion.className = 'sans-connexion';
    sansConnexion.innerHTML = '<div class="sc-boite" role="dialog">' +
      '<svg class="sc-icone" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0' +
      'M8.5 15.5a5 5 0 0 1 7 0M3 3l18 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>' +
      '<h1 class="sc-titre">Pas de connexion</h1>' +
      '<p class="sc-texte">Les photos et les appels de la famille arriveront dès que la connexion revient.</p>' +
      '<p class="sc-conseil">Posez la tablette près d’une fenêtre.</p>' +
      '<p class="sc-texte">Elle cherche toute seule, vous n’avez rien d’autre à faire.</p>' +
      '<button class="sc-fermer">Fermer</button>' +
      '<button class="sc-wifi">En secours : se connecter à un Wi-Fi</button></div>';
    on(sansConnexion.querySelector('.sc-fermer'), 'click', function (e) { e.stopPropagation(); fermerSansConnexion(); });
    on(sansConnexion.querySelector('.sc-wifi'), 'click', function (e) {
      e.stopPropagation();
      fermerSansConnexion();
      if (window.PapoteBienvenue) window.PapoteBienvenue.openWifi();
    });
    // Toucher à côté de la fenêtre la ferme : le bouton SOS de l'accueil n'est jamais caché longtemps.
    on(sansConnexion, 'click', function (e) { e.stopPropagation(); if (e.target === sansConnexion) fermerSansConnexion(); });
    document.body.appendChild(sansConnexion);
    sansConnexionTimer = setTimeout(fermerSansConnexion, SANS_CONNEXION_MS);
  }
  function fermerSansConnexion() {
    clearTimeout(sansConnexionTimer);
    if (!sansConnexion) return;
    if (sansConnexion.parentNode) sansConnexion.parentNode.removeChild(sansConnexion);
    sansConnexion = null;
    connexionFermee();
  }

  // « Pas d'internet » se pose sous « Tablette débranchée », quelle que soit la taille de celle-ci : la
  // grande version (« Pensez à rebrancher la tablette », après 5 min) passait par-dessus un décalage fixe
  // et les deux étiquettes se chevauchaient (Tanguy, T-003, 12/11).
  function placerBandeaux() {
    if (!wifiCard) return;
    var dessus = powerBanner && !powerBanner.hasAttribute('hidden') && powerBanner.offsetHeight;
    var vmin = Math.min(window.innerWidth, window.innerHeight) / 100;
    wifiCard.style.top = dessus ? Math.round(powerBanner.offsetTop + powerBanner.offsetHeight + 2 * vmin) + 'px' : '';
  }

  // Une fois toutes les 30 minutes au plus : si internet ne laisse pas passer Firebase, pas de rechargements en boucle.
  var appelsKo = false;
  function rechargerPourLesAppels() {
    var avant = 0;
    try { avant = Number(window.sessionStorage.getItem('papote.rechargeAppels')) || 0; } catch (e) { }
    // Jamais pendant un écran d'appel ouvert (décompte du SOS compris : un rechargement l'annulerait).
    if (Date.now() - avant < 30 * 60000 || inCall() || overlayPost || isShown('reminder-alert') ||
      (callScreen && !callScreen.hasAttribute('hidden'))) return;
    try { window.sessionStorage.setItem('papote.rechargeAppels', String(Date.now())); } catch (e) { return; }
    if (window.PapoteAndroid && window.PapoteAndroid.logError) window.PapoteAndroid.logError('Appels absents au démarrage : page rechargée');
    window.location.reload();
  }

  // Débranchée : un bandeau sur l'accueil le dit tout de suite, puis demande de rebrancher le chargeur après 5 minutes.
  // (La famille est prévenue en même temps, par la fiche de la tablette.)
  var unpluggedSince = 0;
  var powerBanner = null;
  // Presque vide pendant un jeu (24/12) : l'accueil est caché, la tablette s'éteignait au milieu de la partie sans rien
  // dire. La même étiquette passe devant le jeu, en haut à gauche, sur le titre (aucun bouton dessous).
  var batterieVide = false;
  function placerBatterie() {
    if (!powerBanner) return;
    var surJeu = batterieVide && isShown('view-jeux');
    // Pendant un appel aussi (25/12) : elle s'éteignait au milieu de la conversation. Jamais sur un écran du SOS.
    var surAppel = batterieVide && inCall() && !sosActif();
    if (surAppel) surJeu = false;
    var parent = surJeu || surAppel ? document.body : $('view-home');
    if (powerBanner.parentNode !== parent) parent.appendChild(powerBanner);
    powerBanner.classList.toggle('sur-jeu', surJeu);
    powerBanner.classList.toggle('sur-appel', surAppel);
    document.body.classList.toggle('batterie-jeu', surJeu); // la consigne du jeu lui laisse la place
  }
  // etat (true / false) : donné par Android à l'instant où le chargeur est branché ou retiré (Papote.onPower), pour
  // que le bandeau parte tout de suite au rebranchement au lieu d'attendre le tour suivant (jusqu'à 15 s, Tanguy 09/12).
  function checkPower(etat) {
    if (!android() || !android().isCharging) return;
    var charging = true;
    if (etat === true || etat === false) charging = etat;
    else try { charging = android().isCharging(); } catch (e) { return; }
    var now = Date.now();
    if (charging) unpluggedSince = 0;
    else if (!unpluggedSince) unpluggedSince = now;
    var showIt = !!unpluggedSince; // tout de suite (Tanguy 09/12 : attendre une minute ne sert à rien)
    // Toujours débranchée après 5 minutes : la même pastille, un peu plus grande et plus parlante,
    // calme (Tanguy, 2/11 : « un peu plus gros »). La famille n'est prévenue qu'après 1 heure.
    var longtemps = unpluggedSince && now - unpluggedSince > 5 * 60000;
    // Batterie presque vide (20 % ou moins) et pas branchée : le dire tout de suite, en plus grand. Sans cela, rien ne
    // changeait jusqu'à l'extinction : la tablette s'éteignait sans prévenir (journée de Mamie rejouée, 10/12).
    var niveau = -1;
    try { if (!charging && android().niveauBatterie) niveau = android().niveauBatterie(); } catch (e) { niveau = -1; }
    var presqueVide = !charging && niveau >= 0 && niveau <= 20;
    batterieVide = presqueVide;
    if (presqueVide) { showIt = true; longtemps = true; }
    if (!powerBanner) {
      if (!showIt) return;
      powerBanner = document.createElement('div');
      powerBanner.className = 'power-banner';
      powerBanner.innerHTML = '<svg class="power-plug" viewBox="0 0 24 24" aria-hidden="true">' +
        '<path d="M9 2v5M15 2v5M6 7h12v4a6 6 0 0 1-12 0zM12 17v5" fill="none" stroke="currentColor" ' +
        'stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '<span>Tablette débranchée</span>';
      $('view-home').appendChild(powerBanner);
    }
    show(powerBanner, !!showIt);
    powerBanner.classList.toggle('longtemps', !!longtemps);
    placerBatterie();
    var texteBandeau = presqueVide ? 'Branchez vite la tablette' : longtemps ? 'Pensez à rebrancher la tablette' : 'Tablette débranchée';
    if (powerBanner.querySelector('span').textContent !== texteBandeau) powerBanner.querySelector('span').textContent = texteBandeau;
    document.body.classList.toggle('debranchee', !!showIt);
    placerBandeaux();
  }

  // ---------- Quelqu'un a essayé d'appeler (A49, Tanguy 12/11) ----------
  // Une sonnerie pas entendue (appareils auditifs retirés, autre pièce) ne laissait aucune trace. Une carte
  // calme prend la place de la météo : « Julie a essayé de vous appeler à 10 h 01 ». Pas de bouton (Appeler
  // est juste en dessous), jamais le mot « manqué ». Elle s'en va au premier de : un toucher sur la carte ;
  // un appel abouti (décroché) avec cette personne, dans un sens ou dans l'autre, téléphone ou visio ; la
  // mise en veille du soir, et au plus tard 21 h (minuit pour un appel arrivé après 21 h). Gardée dans la
  // page (localStorage) : elle survit à une relance de Papote, et ne revient jamais le lendemain.
  //   papote.essaisAppel  [{ uid, name, a }] : un par personne, du plus ancien au plus récent
  var ESSAIS_CLE = 'papote.essaisAppel';
  var ESSAIS_TEXTE_MAX = 46; // « Julie et Paul ont essayé de vous appeler » tient sur deux lignes
  var essaisAppel = [];
  try { essaisAppel = JSON.parse(localStorage.getItem(ESSAIS_CLE) || '[]'); } catch (e) { essaisAppel = []; }
  if (!Array.isArray(essaisAppel)) essaisAppel = [];
  var carteEssai = null;

  function garderEssais() {
    try { localStorage.setItem(ESSAIS_CLE, JSON.stringify(essaisAppel)); } catch (e) { }
  }

  // Fin de vie d'une carte : 21 h le jour de l'appel ; minuit pour un appel arrivé après 21 h.
  function finEssai(a) {
    var l = new Date(a);
    if (l.getHours() < 21) l.setHours(21, 0, 0, 0); else l.setHours(24, 0, 0, 0);
    return l.getTime();
  }

  function memePersonne(m, uid, name) {
    if (uid && m.uid) return m.uid === uid;
    return !!name && !!m.name && m.name === name;
  }

  function essaiAppel(uid, name) {
    sosRelancerApresAppelManque(); // appel manqué qui avait annulé un SOS : le SOS repart
    noterEssai(uid, name);
  }
  // Écarté parce que Mamie était déjà en appel : la carte, et la cloche des proches s'il appelait par téléphone (parTel).
  // Le SOS en cours n'est jamais touché.
  function appelEcarte(uid, name, parTel) {
    noterEssai(uid, name);
    if (parTel) noterAppelSim({ uid: uid, name: name }, parTel, false);
  }
  function noterEssai(uid, name) {
    if (!name && uid) { var p = personOf(uid); name = p ? p.name : ''; }
    if (!name) return;
    var now = Date.now();
    essaisAppel = essaisAppel.filter(function (m) { return !memePersonne(m, uid, name); });
    essaisAppel.push({ uid: uid || null, name: String(name), a: now });
    if (essaisAppel.length > 5) essaisAppel = essaisAppel.slice(-5);
    garderEssais();
    afficherEssais();
  }

  // Appel décroché avec cette personne (téléphone ou visio, dans un sens ou dans l'autre) : sa carte s'en va.
  function appelAbouti(uid, name, appelDuSos) {
    sosARelancer = 0; // elle a décroché : un SOS annulé par cet appel le reste
    sosRelance = null;
    // Mamie a parlé à un proche pendant ou après son SOS (30 min) : il l'a appelée (téléphone ou visio), ou il a
    // décroché sa visio. Les autres le savent aussi (SMS « X a répondu au SOS », appli). Les appels par téléphone
    // partis de la tablette (chaîne du SOS ou appel ordinaire, appelDuSos) n'annoncent rien ici : « en ligne » peut
    // être une messagerie (Tanguy, 11/12 : un refus part sur le répondeur, retour aux 2 min 15). Une seule annonce
    // par SOS.
    if (!appelDuSos && (uid || name)) sosDireFin('repondu', { uid: uid || '', name: name || '' });
    // Appel vidéo décroché par-dessus l'écran de fin du SOS : elle a parlé à quelqu'un, il ne revient pas après l'appel.
    if (!appelDuSos && urgenceTextes) { clearTimeout(urgenceTimer); urgenceTimer = setTimeout(urgenceSeFerme, 1000); }
    if (!uid && !name) return;
    var avant = essaisAppel.length;
    essaisAppel = essaisAppel.filter(function (m) { return !memePersonne(m, uid, name); });
    if (essaisAppel.length === avant) return;
    garderEssais();
    afficherEssais();
  }

  function oublierEssais(jusqua) {
    var avant = essaisAppel.length;
    essaisAppel = jusqua ? essaisAppel.filter(function (m) { return m.a > jusqua; }) : [];
    if (essaisAppel.length === avant) return;
    garderEssais();
    afficherEssais();
  }

  // Les proches qui ont essayé d'appeler et qu'on peut rappeler, le plus récent d'abord.
  function aRappeler() {
    var out = [], tous = appelables();
    for (var i = essaisAppel.length - 1; i >= 0; i--) {
      for (var j = 0; j < tous.length; j++) if (memePersonne(essaisAppel[i], tous[j].uid, tous[j].name)) { out.push({ p: tous[j], a: essaisAppel[i].a }); break; }
    }
    return out;
  }

  function heureEssai(a) {
    var d = new Date(a);
    return d.getHours() + 'h' + pad(d.getMinutes());
  }

  function afficherEssais() { afficherCarteEssais(); majAccueil(); }
  function afficherCarteEssais() {
    var now = Date.now();
    var avant = essaisAppel.length;
    // Horloge pas sûre : rien n'expire (une heure fausse effacerait tout) ; la carte reste jusqu'au toucher.
    if (heureSure()) essaisAppel = essaisAppel.filter(function (m) { return now < finEssai(m.a) && m.a <= now + 60000; });
    if (essaisAppel.length !== avant) garderEssais();
    var actif = essaisAppel.length > 0 && !!$('weather');
    document.body.classList.toggle('essai-appel-actif', actif);
    if (!actif) { if (carteEssai) show(carteEssai, false); return; }
    if (!carteEssai) {
      carteEssai = el2('div', 'essai-appel');
      carteEssai.id = 'essai-appel';
      carteEssai.setAttribute('role', 'status');
      // Toucher la carte : « Qui voulez-vous appeler ? », la personne qui a essayé en premier et mise en avant
      // (tests du 21/11 : les 6 personnages touchaient la carte pour rappeler, elle disparaissait sans rien faire).
      // Personne à rappeler (aucun numéro) : la carte s'en va, comme avant.
      on(carteEssai, 'click', function (e) {
        e.stopPropagation();
        if (aRappeler().length) { pickerPage = 0; showPicker(); } else oublierEssais(0);
      });
      $('weather').parentNode.insertBefore(carteEssai, $('weather').nextSibling);
    }
    var dernier = essaisAppel[essaisAppel.length - 1];
    var texte = el2('p', 'essai-appel-texte');
    var deux = essaisAppel.length === 2 ? essaisAppel[0].name + ' et ' + dernier.name + ' ont essayé de vous appeler' : '';
    if (deux && deux.length <= ESSAIS_TEXTE_MAX) {
      texte.appendChild(el2('span', 'nom-entier', essaisAppel[0].name));
      texte.appendChild(document.createTextNode(' et '));
      texte.appendChild(el2('span', 'nom-entier', dernier.name));
      texte.appendChild(document.createTextNode(' ont essayé de vous appeler'));
    } else {
      // Une personne, trois ou plus, ou deux prénoms trop longs : la plus récente seule, avec l'heure.
      texte.appendChild(el2('span', 'nom-entier', dernier.name));
      // Le prénom reste d'un bloc (pas de coupure au tiret).
      texte.appendChild(document.createTextNode(' a essayé de vous appeler' + (heureSure() ? ' à ' : '')));
      if (heureSure()) texte.appendChild(el2('b', '', heureEssai(dernier.a)));
    }
    carteEssai.innerHTML = '';
    carteEssai.appendChild(texte);
    show(carteEssai, true);
  }
  setInterval(afficherEssais, 60000);

  // ---------- Appeler la famille (appel audio, sans vidéo) ----------
  // Un gros bouton « Appeler » sur l'accueil. CALL_MODE 'famille' : tout le monde sonne, le premier
  // qui décroche a l'appel. 'personne' : on choisit qui appeler, avec sa photo.
  // L'appel lui-même : window.papoteCallFamily({ to, onState }) dans appels.js (fil des appels).

  var CALL_MODE = 'personne';
  var PER_PAGE = 3;   // 3 visages à la fois, en grand (Tanguy, 26/10)
  var pickerPage = 0;
  var people = [];
  var callScreen = null;
  var outCall = null;

  function setPeople(list) { people = list || []; majBoutonAppeler(); majAccueil(); }

  // « Appeler » : seulement les proches qui ont un portable (appel par la carte SIM ; toute tablette en a
  // une). Plus d'appel par internet depuis cette liste : un proche sans numéro sonnait une minute dans
  // l'appli, sans messagerie ni « pas de réponse » rapide (Tanguy, 13/11). Personne : pas de bouton.
  // Une seule liste d'ordre (Tanguy, 30/11) : « Qui voulez-vous appeler ? » suit le même ordre que le SOS
  // (phonePeople : l'ordre d'appel choisi dans l'app, sinon responsables d'abord). Le SOS appelle les 5 premiers.
  function appelables() {
    return phonePeople();
  }
  function majBoutonAppeler() {
    var b = document.querySelector('#view-home .call-btn');
    if (b) show(b, appelables().length > 0);
  }

  function callApiReady() { return typeof window.papoteCallFamily === 'function'; }

  function initialOf(name) { return (name || '?').charAt(0).toUpperCase(); }

  // Les visages de la famille (jusqu'à trois) : pour l'appel de toute la famille (SOS).
  function famillePhotos() {
    var box = el2('div', 'call-face family faces', '');
    var n = 0;
    for (var i = 0; i < people.length && n < 3; i++) {
      if (!faces[people[i].uid]) continue;
      box.appendChild(faceEl(people[i].uid, people[i].name, 'sos-face'));
      n++;
    }
    if (!n) return el2('span', 'call-face family', '');
    return box;
  }
  function faceEl(uid, name, cls, url) {
    var face = url || (uid && faces[uid]);
    var e;
    if (face) {
      e = document.createElement('img');
      e.setAttribute('src', face);
      e.setAttribute('alt', '');
    } else {
      e = document.createElement('span');
      e.textContent = initialOf(name);
    }
    e.className = cls;
    return e;
  }

  function ensureCallScreen() {
    if (callScreen) return;
    callScreen = document.createElement('div');
    callScreen.className = 'call-out';
    callScreen.setAttribute('hidden', '');
    document.body.appendChild(callScreen);
    douxContenu(callScreen);
  }

  // Tonalité « ça sonne » pendant que Mamie appelle (comme un téléphone en France :
  // 440 Hz, 1,5 s puis 3,5 s de silence), douce, jusqu'à la réponse ou la fin de l'appel.
  // Tanguy, 30/12 (« le bip a un très léger grésillement ») : « playback » garde une réserve de son plus grande, la
  // tablette ouvre le micro pendant la première note et le son en manquait ; et la note est baissée en 30 ms avant la
  // mise en veille. Coupée net, elle claquait, et son reste repartait par-dessus l'appel suivant.
  var ringbackCtx = null;
  var ringbackSortie = null;
  var ringbackTimer = null;
  function startRingback() {
    if (ringbackTimer) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!ringbackCtx) ringbackCtx = new AC({ latencyHint: 'playback' });
      if (ringbackCtx.resume) ringbackCtx.resume();
      ringbackSortie = ringbackCtx.createGain();
      ringbackSortie.connect(ringbackCtx.destination);
    } catch (e) { return; }
    var beep = function () {
      try {
        var ctx = ringbackCtx, t = ctx.currentTime + 0.05;
        var osc = ctx.createOscillator(), gain = ctx.createGain();
        osc.frequency.value = 440;
        gain.gain.value = 0;
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.06, t + 0.03);
        gain.gain.setValueAtTime(0.06, t + 1.47);
        gain.gain.linearRampToValueAtTime(0, t + 1.5);
        osc.connect(gain);
        gain.connect(ringbackSortie);
        osc.start(t);
        osc.stop(t + 1.55);
      } catch (e) { }
    };
    beep();
    ringbackTimer = setInterval(beep, 5000);
  }
  function stopRingback() {
    if (!ringbackTimer) return;
    clearInterval(ringbackTimer);
    ringbackTimer = null;
    var ctx = ringbackCtx, sortie = ringbackSortie;
    ringbackSortie = null;
    try {
      var fin = ctx.currentTime + 0.05; // un peu plus tard : l'horloge lue ici retarde sur le son déjà préparé
      sortie.gain.setValueAtTime(1, fin);
      sortie.gain.linearRampToValueAtTime(0, fin + 0.03);
    } catch (e) { }
    setTimeout(function () {
      try { sortie.disconnect(); } catch (e) { }
      // Le moteur de son s'endort entre deux appels (startRingback le réveille) : sinon il tourne à vide.
      try { if (!ringbackTimer && ctx && ctx.suspend) ctx.suspend(); } catch (e) { }
    }, 200);
  }

  function closeCallScreen() {
    stopRingback();
    // Écran du décompte fermé (Annuler, garde-fou…) : le SOS n'est plus « en décompte ».
    if (sosEtat && sosEtat.phase === 'decompte') { clearInterval(sosTimer); sosFini(); }
    if (callScreen) { callScreen.setAttribute('hidden', ''); callScreen.innerHTML = ''; }
    urgenceTextes = null;
    clearTimeout(urgenceTimer);
    outCall = null;
    apparu('visages'); // l'accueil revient sous le doigt : un visage touché trop tôt n'appelle personne
    // Un rappel arrivé pendant « Qui voulez-vous appeler ? » ou le décompte du SOS s'affiche tout de suite, pas à la minute suivante.
    setTimeout(checkReminders, 500);
    // SOS lancé depuis l'écran verrouillé : il revient.
    if (window.papoteSosEnCours) { window.papoteSosEnCours = false; afficherVerrou(); }
  }

  function el2(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  // Choix de la personne (mode 'personne') : les visages en grand.
  function showPicker() {
    ensureCallScreen();
    callScreen.innerHTML = '';
    stopRingback();
    callScreen.className = 'call-out picker';
    callScreen.removeAttribute('hidden');
    callScreen.appendChild(el2('h1', 'call-title', 'Qui voulez-vous appeler ?'));
    var tous = appelables();
    // Ceux qui ont essayé d'appeler aujourd'hui passent devant, avec « a essayé de vous appeler » sur leur carte.
    var essais = aRappeler(), heures = {};
    for (var k = essais.length - 1; k >= 0; k--) {
      tous.splice(tous.indexOf(essais[k].p), 1);
      tous.unshift(essais[k].p);
      heures[essais[k].p.uid || essais[k].p.name] = essais[k].a;
    }
    if (!tous.length) callScreen.appendChild(el2('p', 'call-sub', 'Personne à appeler pour le moment.'));
    var pages = Math.max(1, Math.ceil(tous.length / PER_PAGE));
    if (pickerPage >= pages) pickerPage = 0;
    var grid = el2('div', 'call-people');
    var noms = [];
    var list = tous.slice(pickerPage * PER_PAGE, pickerPage * PER_PAGE + PER_PAGE);
    for (var i = 0; i < list.length; i++) {
      (function (p) {
        var b = el2('button', 'call-person');
        b.appendChild(faceEl(p.uid, p.name, 'call-person-face'));
        var nom = el2('span', 'call-person-name', p.name);
        b.appendChild(nom);
        noms.push(nom);
        var quand = heures[p.uid || p.name];
        if (quand) {
          b.className += ' a-essaye';
          b.appendChild(el2('span', 'call-person-essai', heureSure() ? 'vous a appelé à ' + heureEssai(quand) : 'vous a appelé'));
        }
        on(b, 'click', function () { if (!tropTot('picker', b)) startCall(p.uid, p.name); });
        grid.appendChild(b);
      })(list[i]);
    }
    // Plus de 4 personnes : une grande flèche de chaque côté des visages (demande de Tanguy, 26/10).
    // Au bout de la liste, la flèche est cachée mais garde sa place : les visages ne bougent pas.
    var strip = el2('div', 'call-strip');
    // Un prénom long (« Marie-Françoise ») tient sur deux lignes : visages un peu plus petits, sinon le titre
    // et « Accueil » touchaient les bords de l'écran (revue mesurée, 24/11).
    for (var n = 0; n < list.length; n++) if (String(list[n].name || '').length > 10) { strip.className += ' noms-longs'; break; }
    if (pages > 1) strip.appendChild(pageArrow('left', pickerPage === 0, -1));
    strip.appendChild(grid);
    if (pages > 1) strip.appendChild(pageArrow('right', pickerPage >= pages - 1, 1));
    callScreen.appendChild(strip);
    var row = el2('div', 'call-nav');
    var back = el2('button', 'call-back');
    back.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3 2 11.5h3V21h5.5v-6h3v6H19v-9.5h3z"/></svg><span>Accueil</span>'; // le même bouton que dans les photos (Tanguy, 20/11)
    on(back, 'click', function () { pickerPage = 0; closeCallScreen(); });
    row.appendChild(back);
    callScreen.appendChild(row);
    // Un prénom ne se coupe JAMAIS au milieu (« Emmanu / el » chez Mamie, Tanguy 13/12) : il rapetisse jusqu'à tenir
    // en entier dans sa case, et les prénoms de la page prennent tous la taille du plus petit. Seul un prénom
    // démesuré (40 lettres d'un seul mot) se coupe encore, sur deux lignes, sinon il serait illisible (revue du 03/12).
    var petite = 0, coupe = false;
    for (var m = 0; m < noms.length; m++) {
      var t = ajusterNom(noms[m]);
      if (/nom-coupe/.test(noms[m].className)) coupe = true;
      else if (t && (!petite || t < petite)) petite = t;
    }
    if (petite && !coupe) for (var q = 0; q < noms.length; q++) noms[q].style.fontSize = petite + 'px';
    armPickerIdle();
  }

  // Rend la taille (en pixels) à laquelle le prénom tient dans sa case, 0 si rien n'a pu être mesuré.
  function ajusterNom(el) {
    var taille = parseFloat(getComputedStyle(el).fontSize), boite = el.parentNode;
    if (!taille || !boite || !boite.clientWidth) return 0;
    var bs = getComputedStyle(boite);
    var large = boite.clientWidth - parseFloat(bs.paddingLeft) - parseFloat(bs.paddingRight);
    function tient() {
      var r = el.getBoundingClientRect();
      var ligne = parseFloat(getComputedStyle(el).lineHeight) || taille * 1.2;
      return r.width <= large + 1 && r.height <= ligne * 2.3;
    }
    function rapetisser(fois) {
      for (var i = 0; i < fois && !tient(); i++) { taille *= 0.92; el.style.fontSize = taille + 'px'; }
    }
    // D'abord sans jamais couper un mot (un mot trop large dépasse de la case : la largeur mesurée le dit),
    // jusqu'à un peu plus de la moitié de la taille.
    rapetisser(7);
    if (!tient()) { el.className += ' nom-coupe'; rapetisser(9); }
    return taille;
  }

  function pageArrow(side, off, step) {
    var b = el2('button', 'call-arrow ' + side);
    b.setAttribute('aria-label', step < 0 ? 'Personnes précédentes' : 'Personnes suivantes');
    b.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + (step < 0 ? 'M15 4 7 12l8 8' : 'M9 4l8 8-8 8') + '"/></svg>';
    b.disabled = off;
    on(b, 'click', function () { pickerPage += step; showPicker(); });
    return b;
  }

  // Liste « Qui voulez-vous appeler ? » : retour à l'accueil après 1 minute sans toucher l'écran ;
  // 20 s seulement quand la liste revient après un appel sans réponse (Tanguy, 2/11) : Mamie n'a
  // rien demandé de plus, l'accueil revient tout seul.
  var PICKER_IDLE_MS = 60000;
  var PICKER_APRES_APPEL_MS = 20000;
  var pickerIdleMs = PICKER_IDLE_MS;
  var pickerTimer = null;
  function pickerOpen() {
    return !!callScreen && !callScreen.hasAttribute('hidden') && /\bpicker\b/.test(callScreen.className);
  }
  function armPickerIdle() {
    clearTimeout(pickerTimer);
    if (!pickerOpen()) return;
    pickerTimer = setTimeout(function () {
      if (pickerOpen()) { pickerPage = 0; closeCallScreen(); }
    }, pickerIdleMs);
  }
  document.addEventListener('pointerdown', function () { pickerIdleMs = PICKER_IDLE_MS; armPickerIdle(); }, true);
  // La liste revenue toute seule après un appel : son compte à rebours démarre sans toucher.
  function showPickerApresAppel() {
    // Accueil « Proches à appeler » : les visages sont déjà sur l'accueil, pas besoin de la liste par-dessus.
    if (accueilVisages()) { closeCallScreen(); return; }
    pickerIdleMs = PICKER_APRES_APPEL_MS;
    showPicker();
    // La liste revient seule 4 s après « n'a pas pu répondre » : Mamie, qui touchait cet écran pour en sortir, appelait
    // sans le vouloir le proche tombé sous son doigt (3e passe, 10/12). Le doigt déjà parti ne lance rien.
    apparu('picker');
    armPickerIdle();
  }

  function onCallButton() {
    pickerPage = 0;
    if (CALL_MODE === 'personne') showPicker();
    else startCall(null, '');
  }

  // Liaison de l'appel perdue puis refaite toute seule (appels.js, états reconnecting / reconnected) : seule la
  // petite ligne sous le nom change, l'écran ne bouge pas et « Raccrocher » reste sous le doigt.
  var EN_LIGNE = '\u00a0'; // pas de consigne pour parler (Tanguy, 24/12) : la ligne attend « Reconnexion… »
  function liaisonAppel(state) {
    if (state !== 'reconnecting' && state !== 'reconnected') return false;
    var sub = callScreen && !callScreen.hasAttribute('hidden') ? callScreen.querySelector('.call-sub') : null;
    if (sub && /state-connected/.test(callScreen.className)) sub.textContent = state === 'reconnecting' ? 'Reconnexion…' : EN_LIGNE;
    return true;
  }
  var decrocheA = 0, DECROCHE_GARDE_MS = 1000; // voir « Raccrocher » ci-dessous
  // Écran d'appel : la personne (ou « la famille »), l'état, et le grand bouton rouge.
  function renderCall(state, title, sub, uid, name, faceUrl) {
    ensureCallScreen();
    callScreen.innerHTML = '';
    callScreen.removeAttribute('hidden');
    callScreen.className = 'call-out state-' + state;
    if (state === 'ringing') startRingback(); else stopRingback();
    // Appel du 15 : pas de photo (ni de la famille, ni d'initiale), seulement le texte.
    var urgence = !!(gsm && (gsm.urgence || gsm.rappel)) && state !== 'ended';
    if (urgence) callScreen.className += ' urgence';
    var face = urgence ? null : uid || name || faceUrl ? faceEl(uid, name, 'call-face', faceUrl) : famillePhotos();
    if (face && !uid && !name && !faceUrl && !/faces/.test(face.className)) face.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16 11a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm-8 0a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm0 2c-2.3 0-7 1.2-7 3.5V19h14v-2.5C15 14.2 10.3 13 8 13zm8 0c-.3 0-.6 0-1 .1 1.2.8 2 1.9 2 3.4V19h6v-2.5c0-2.3-4.7-3.5-7-3.5z"/></svg>';
    if (face) callScreen.appendChild(face);
    callScreen.appendChild(el2('h1', 'call-title', title));
    if (sub) callScreen.appendChild(el2('p', 'call-sub', sub));
    if (state === 'ringing' || state === 'connected' || state === 'starting') {
      var hang = el2('button', 'call-hangup');
      hang.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08a.956.956 0 0 1-.29-.7c0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.11-.7-.28a11.27 11.27 0 0 0-2.67-1.85.996.996 0 0 1-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z"/></svg><span>Raccrocher</span>';
      // Le combiné couché, comme sur « Décrocher » (Tanguy, 20/11) : une Mamie qui ne lit pas reconnaît le bouton.
      hang.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(135deg)"><path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z"/></svg><span>Raccrocher</span>';
      on(hang, 'click', function () {
        // « Raccrocher » arrive sous le doigt, à la place de « Décrocher » ou de « Appeler Julie » : un 2e appui (doigt
        // qui appuie deux fois) ne doit pas couper l'appel tout juste pris ou lancé (banc d'utilisateurs, Tanguy 19/11).
        if (Date.now() - decrocheA < DECROCHE_GARDE_MS) return;
        // Pendant un SOS, « Raccrocher » arrête tout : l'appel en cours et les proches suivants (Tanguy, 19/11).
        if (gsm && gsm.urgence) { gsmHangup(true); return; } // le 15 : seulement cet appel, le SOS en attente continue
        if (sosEtat || (gsm && gsm.sos)) { sosRaccrocher(); return; }
        if (gsm) { gsmHangup(true); return; }
        if (outCall && outCall.hangup) { try { outCall.hangup(); } catch (e) { } }
        closeCallScreen();
      });
      callScreen.appendChild(hang);
    }
  }

  // ---------- Appels par la carte SIM (chantier téléphone, 29/10) ----------
  // Décision de Tanguy : depuis la tablette, Mamie appelle TOUJOURS par téléphone (la ligne, 0 Mo) ;
  // la visio ne part plus que depuis l'app du proche. Un proche sans numéro est encore appelé par internet.
  // Android (AppelGsm.java) nous dit l'état de l'appel : Papote.onGsm({etat, sortant, numero, uid, name, cause}).
  // Un proche appelle : ça sonne (photo, « vous appelle »), Mamie décroche avec le gros bouton, jamais
  // tout seul. Mamie appelle sans réponse : on raccroche au bout de 18 s, 33 s si l'appel passe en 3G (armerSansReponse).
  var gsm = null;          // { uid, name, tel, sortant, enLigne, timer, onEnd }
  var reveilAppel = false;
  // Le SAMU rappelle (Tanguy, 25/12) : dans l'heure après un appel du 15, un numéro qui n'est pas celui d'un proche
  // (AppelGsm : etat.rappel). S'il arrive pendant une conversation (enPlus), il sonne par-dessus et elle attend ici ;
  // « Décrocher » la raccroche, sinon elle revient à l'écran.
  var gsmDessous = null;
  var RAPPEL_15 = 'Sans doute le SAMU'; // jamais affirmé : le numéro est inconnu ou masqué

  // Même numéro (9 derniers chiffres : 06…, +33 6…).
  function memeNumero(a, b) {
    var x = String(a).replace(/\D/g, ''), y = String(b).replace(/\D/g, '');
    return x.length >= 9 && y.length >= 9 && x.slice(-9) === y.slice(-9);
  }

  function gsmReady() {
    try { return !!(android() && android().phoneReady && android().phoneReady()); } catch (e) { return false; }
  }

  function personOf(uid) {
    for (var i = 0; i < people.length; i++) if (people[i].uid === uid) return people[i];
    return null;
  }

  // Ordre d'appel du SOS choisi par un responsable dans l'app (families/{fid}.sosOrdre, liste d'uid) ;
  // null : ordre par défaut. Les proches absents de la liste suivent, dans l'ordre par défaut.
  var sosOrdre = null;

  // Les proches joignables par téléphone, dans l'ordre du SOS : celui choisi dans l'app s'il existe,
  // sinon responsables d'abord (ordre de la liste « Qui appeler ? » ensuite). Deux passes plutôt que
  // sort() : ordre stable sur les vieilles WebView.
  function phonePeople() {
    var resp = [], autres = [], i, j;
    for (i = 0; i < people.length; i++) if (people[i].tel) (people[i].responsable ? resp : autres).push(people[i]);
    var defaut = resp.concat(autres);
    if (!sosOrdre || !sosOrdre.length) return defaut;
    var tete = [];
    for (i = 0; i < sosOrdre.length; i++) {
      for (j = 0; j < defaut.length; j++) if (defaut[j].uid === sosOrdre[i] && tete.indexOf(defaut[j]) < 0) tete.push(defaut[j]);
    }
    for (j = 0; j < defaut.length; j++) if (tete.indexOf(defaut[j]) < 0) tete.push(defaut[j]);
    return tete;
  }

  var raccrochage = 0;
  function raccrochageVu() {
    if (!callScreen || callScreen.hasAttribute('hidden')) return;
    var bouton = callScreen.querySelector('.call-hangup');
    var sub = callScreen.querySelector('.call-sub');
    // « Ça part » n'a pas de petite ligne : le titre le dit alors (même place, rien ne saute).
    var ligne = sub || callScreen.querySelector('.call-title');
    if (ligne) ligne.textContent = 'Fin de l’appel…';
    if (!bouton) return;
    // Pas de bouton pendant l'attente ; il garde sa place, rien ne saute. Si Android ne dit rien, il revient.
    bouton.style.visibility = 'hidden';
    setTimeout(function () { if (document.body.contains(bouton)) bouton.style.visibility = ''; }, 4000);
  }

  // parAppui : Mamie a touché « Raccrocher » (l'écran le montre aussitôt). Un raccrochage décidé par la tablette
  // elle-même (délai sans réponse, appel en double) ne change pas l'écran : la suite s'en charge.
  function gsmHangup(parAppui) {
    // Double touche sur « Raccrocher » : un seul raccrochage (le 2e disait à tort « plus d'appel »).
    if (Date.now() - raccrochage < 1500) return;
    raccrochage = Date.now();
    var ok = false;
    if (android() && android().phoneHangup) { try { ok = android().phoneHangup() !== false; } catch (e) { ok = false; } }
    // Android raccroche et le dira (« fin ») : en attendant, l'écran montre tout de suite que l'appui a été pris
    // (revue des boutons du 04/12 : rien ne bougeait jusqu'à la réponse d'Android).
    if (ok) { if (parAppui === true) raccrochageVu(); return; }
    // Android n'a plus d'appel à raccrocher (bug du 29/10 : écran resté sur « Appel vers… ») :
    // l'écran se ferme quand même, comme à la fin de l'appel.
    if (gsm) onGsm({ etat: 'fin', cause: 'raccroche' }); else closeCallScreen();
  }

  // Un écran d'appel téléphone sans nouvelle d'Android pendant 60 s : on lui demande où en est
  // l'appel ; s'il n'y en a plus, l'écran se ferme et l'accueil revient (jamais d'écran bloqué).
  var GSM_VEILLE_MS = 60000;
  var gsmVeille = null;
  function gsmSurveiller() {
    clearTimeout(gsmVeille);
    if (!gsm) return;
    gsmVeille = setTimeout(function () {
      if (!gsm) return;
      var etat = null;
      try { etat = JSON.parse((android() && android().phoneState) ? (android().phoneState() || '{}') : '{}'); } catch (e) { etat = null; }
      if (etat && etat.etat && etat.etat !== 'fin') { gsmSurveiller(); return; }
      onGsm({ etat: 'fin', cause: 'raccroche' });
    }, GSM_VEILLE_MS);
  }

  function gsmClear() {
    gsmVisageStop();
    if (gsm) clearTimeout(gsm.timer);
    clearTimeout(gsmVeille);
    clearTimeout(sosReponseSure);
    var surVisio = !!(gsm && gsm.rappel && etatAppelsInternet());
    clearTimeout(sosPlace);
    gsm = null;
    gsmDessous = null;
    if (android() && android().ring) android().ring(false);
    // Appel vidéo sous la sonnerie du SAMU pas décrochée : il garde son haut-parleur.
    if (android() && android().inCall && !surVisio) android().inCall(false);
    // Rallumée pour un appel la nuit : la veille reprend d'elle-même une fois l'écran d'appel fermé (updateSleep).
    if (reveilAppel) { reveilAppel = false; updateSleep(); }
  }

  // SOS : Android publie « fin » dès STATE_DISCONNECTING, mais garde l'appel (AppelGsm.enCours) jusqu'à
  // onCallRemoved : le proche suivant attend que la ligne se libère (phoneCall refusé) au lieu d'être sauté.
  var SOS_LIGNE_ESSAIS = 12, SOS_LIGNE_MS = 500;
  // Tanguy, 27/11 (revue des règles) : 2 min 15 et plus 40 s. Un appel refusé part sur la messagerie du proche,
  // qui reste en ligne jusqu'à 2 min 07 : à 40 s elle comptait comme une réponse et plus personne n'était appelé.
  // Tanguy, 11/12 : un refus part sur le répondeur, retour aux 2 min 15 (l'arrêt du SOS dès un « en ligne » de plus
  // de 4,5 s, essayé le matin même, prenait la messagerie d'un refus, en ligne en 4 à 8 s, pour une réponse).
  var SOS_REPONDU_MS = 135000;

  // Mamie appelle (appel ordinaire ou SOS) : deux règles mesurées sur T-003 (carte Sosh, 13/11 et 19/11)
  // et choisies par Tanguy le 19/11, pour qu'elle ne reste jamais à parler à une messagerie.
  // Android ne dit pas quand ça commence à sonner chez le proche : tout est compté depuis le départ de l'appel.
  //  - Sans réponse au bout de 18 s : on raccroche (SOS : proche suivant). La messagerie du proche prend
  //    l'appel au plus tôt à 20,2 s (mesuré 20,2 à 23,5 s) ; s'il allait répondre, il rappelle.
  //  - « En ligne » en moins de 4,5 s : c'est la messagerie d'un téléphone éteint ou sans réseau (mesuré
  //    2,0 à 3,7 s ; le décroché le plus rapide possible, 4,66 s) : on raccroche (SOS : proche suivant).
  //  - La règle voulue par Tanguy (redite le 26/12) : 18 s À PARTIR DE LA SONNERIE chez le proche. Android ne la dit
  //    pas : en 4G elle commence 1,4 à 3,9 s après le départ (mesuré), 18 s en tout suffisent. En 2G ou 3G (Mamie, 25
  //    et 26/12), le téléphone du proche avait sonné moins de 3 s quand on a raccroché à 18 s : elle commence donc
  //    vers 15 s, d'où 33 s en tout (15 + 18), SOS compris. Sa messagerie arrive plus tard d'autant.
  // Réglables à distance (families/{fid}.reglagesAppel, en secondes, lu par Sync.java), bornés ici aussi.
  // NON couvert : un appel refusé part en messagerie en 4 à 8 s, comme un vrai décroché.
  var APPEL_SANS_REPONSE_DEFAUT_MS = 18000, APPEL_SANS_REPONSE_LENT_MS = 33000, APPEL_MESSAGERIE_DEFAUT_MS = 4500;
  var appelSansReponseMs = APPEL_SANS_REPONSE_DEFAUT_MS, appelMessagerieMs = APPEL_MESSAGERIE_DEFAUT_MS;
  // La règle des 4,5 s ne voit rien en 2G ou 3G : l'appel y met une quinzaine de secondes à aboutir. Le bon délai n'est
  // pas mesuré, et trop long il raccrocherait au nez d'un proche : null = 4,5 s partout, réglable à distance.
  var appelMessagerieLentMs = null;
  function delaiMessagerie() {
    return appelMessagerieLentMs !== null && appelReseauLent() ? appelMessagerieLentMs : appelMessagerieMs;
  }
  var appelSansReponseRegle = false; // délai réglé à distance : il vaut tel quel, sur tous les réseaux
  function setReglagesAppel(r) {
    var sr = r && typeof r.sansReponseMs === 'number' && isFinite(r.sansReponseMs) ? r.sansReponseMs : APPEL_SANS_REPONSE_DEFAUT_MS;
    var me = r && typeof r.messagerieMs === 'number' && isFinite(r.messagerieMs) ? r.messagerieMs : APPEL_MESSAGERIE_DEFAUT_MS;
    appelSansReponseRegle = !!(r && typeof r.sansReponseMs === 'number' && isFinite(r.sansReponseMs));
    appelSansReponseMs = Math.max(10000, Math.min(45000, sr));
    appelMessagerieMs = Math.max(0, Math.min(8000, me)); // 0 : règle de la messagerie directe coupée
    var ml = r && typeof r.messagerieLentMs === 'number' && isFinite(r.messagerieLentMs) ? r.messagerieLentMs : null;
    appelMessagerieLentMs = ml === null ? null : Math.max(0, Math.min(20000, ml));
  }
  function noterAppel(texte) {
    try { if (android() && android().logAppel) android().logAppel(texte); } catch (e) { }
  }
  // L'appel en cours passe-t-il en 2G ou 3G (AppelGsm.reseauLent) ? Android ne le sait qu'une fois l'appel lancé.
  function appelReseauLent() {
    try { return !!(android() && android().phoneSlowNetwork && android().phoneSlowNetwork()); } catch (e) { return false; }
  }
  // Sans réponse : la page raccroche.
  function armerSansReponse() {
    clearTimeout(gsm.timer);
    var appel = gsm;
    var delai = gsm.reseauLent ? Math.max(appelSansReponseMs, APPEL_SANS_REPONSE_LENT_MS) : appelSansReponseMs;
    var reste = delai - (Date.now() - gsm.depart);
    gsm.timer = setTimeout(function () {
      if (gsm === appel && gsm.sortant && !gsm.enLigne) {
        if (!appelSansReponseRegle && !gsm.reseauLent && appelReseauLent()) {
          gsm.reseauLent = true;
          armerSansReponse();
          return;
        }
        gsm.sansReponse = true;
        noterAppel((gsm.sos ? 'SOS : ' : 'Appel : ') + gsm.who + ' sans réponse après ' + Math.round(delai / 1000) + ' s, raccroché' + (gsm.sos ? ', proche suivant' : ''));
        raccrochage = 0;
        gsmHangup();
      }
    }, Math.max(0, reste));
  }

  // Mamie appelle un proche par téléphone. onEnd(repondu) : pour le SOS, qui enchaîne les proches.
  function startGsmCall(uid, name, tel, onEnd, essai) {
    var who = name || 'votre proche';
    gsmClear();
    gsm = { uid: uid, name: name, tel: tel, sortant: true, enLigne: false, timer: null, onEnd: onEnd || null, who: who, sos: !!onEnd, depart: Date.now() };
    if (gsm.sos) renderSos('starting', 'SOS : on appelle ' + who + '…', uid, name);
    else renderCall('starting', 'Appel vers ' + who + '…', '', uid, name);
    var parti = false;
    try { parti = !!(android().phoneCall(tel)); } catch (e) { parti = false; }
    if (!parti && gsm.sos && (essai || 0) < SOS_LIGNE_ESSAIS) {
      var attente = gsm;
      setTimeout(function () { if (gsm === attente) startGsmCall(uid, name, tel, onEnd, (essai || 0) + 1); }, SOS_LIGNE_MS);
      return;
    }
    if (!parti) {
      gsmFinish('L’appel n’a pas pu partir', 'Réessayez dans un moment.', true, false);
      return;
    }
    gsm.depart = Date.now(); // l'appel est parti : les deux délais se comptent d'ici
    if (gsm.sos) sosNoter({ depart: gsm.depart });
    armerSansReponse();
    gsmSurveiller();
  }

  // SOS par téléphone : l'écran dit SOS (la famille a reçu un SMS), proche après proche.
  // Vrai seulement si Android a bien envoyé le SMS du SOS (pas de carte SIM, pas de réseau : faux).
  var sosSmsParti = false;
  function renderSos(state, title, uid, name) {
    renderCall(state, title, sosSmsParti ? 'Votre SOS est parti par SMS.' : '', uid, name);
    callScreen.className += ' sos';
  }

  // Fin d'un appel téléphone : message 4 s, puis la liste des personnes (pas de réponse) ou l'accueil.
  function gsmFinish(title, sub, backToList, repondu) {
    var onEnd = gsm && gsm.onEnd;
    var uid = gsm && gsm.uid, nom = gsm && gsm.name;
    gsmClear();
    if (onEnd) { onEnd(repondu); return; }
    // Un proche a appelé sans que Mamie décroche : l'écran de fin du SOS qu'il couvrait revient ensuite.
    var urgence = !repondu && !backToList ? urgenceTextes : null;
    if (!repondu && isShown('call-view') && etatAppelsInternet()) { closeCallScreen(); return; } // l'appel vidéo continue
    renderCall('ended', title, sub, uid, nom);
    setTimeout(function () {
      if (!gsm && /state-ended/.test(callScreen.className)) {
        if (/\bsos-urgence\b/.test(callScreen.className)) return; // l'écran du SOS est arrivé entre-temps : il reste
        if (sosEcranSonne && sosEssai) sosEcranSonne();
        else if (urgence && urgenceTextes && (!urgence.attente || sosEtat)) sosEcranUrgence(urgence.title, urgence.sub, urgence.attente, urgence.sansInternet);
        else if (backToList && CALL_MODE === 'personne') showPickerApresAppel(); else closeCallScreen();
      }
    }, 4000);
  }

  // Un proche appelle par téléphone : sa photo, « vous appelle », Décrocher en grand.
  function showGsmRing(etat) {
    closeOverlayForCall();
    var rappel = !!(gsm && gsm.rappel);
    var name = rappel ? RAPPEL_15 : etat.name || '';
    ensureCallScreen();
    callScreen.innerHTML = '';
    stopRingback();
    callScreen.removeAttribute('hidden');
    // Sans photo du proche : la carte seule sur toute la largeur, « Décrocher » au milieu de l'écran, comme la sonnerie
    // d'un appel vidéo sans photo (Tanguy, 11/12). Avant : un panneau à droite avec son initiale en grand.
    var photo = !!(etat.uid && faces[etat.uid]);
    callScreen.className = 'call-out gsm-ring state-ringing' + (photo ? '' : ' sans-photo') + (rappel ? ' rappel-15' : '');
    // La nuit : l'écran se rallume (et l'écran noir de veille s'efface) le temps de l'appel.
    if (asleep) { reveilAppel = true; updateSleep(); }
    if (photo) callScreen.appendChild(faceEl(etat.uid, name || 'Un proche', 'call-face'));
    callScreen.appendChild(el2('h1', 'call-title', name || 'Un proche'));
    callScreen.appendChild(el2('p', 'call-sub', 'vous appelle'));
    // Le même bouton que « Décrocher » d'un appel vidéo (#ring-answer) : mêmes classes, mêmes règles (Tanguy, 11/12).
    var yes = el2('button', 'call-btn answer call-answer', '');
    // Le combiné, comme sur « Appeler » : une Mamie qui ne lit pas reconnaît le bouton (banc utilisateurs, 19/11).
    yes.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z"/></svg><span>Décrocher</span>';
    on(yes, 'click', function () {
      decrocheA = Date.now();
      // Appel vidéo en cours : il s'arrête, le SAMU passe avant.
      if (gsm && gsm.rappel && etatAppelsInternet()) quitterInternet();
      var pris = false;
      if (android() && android().phoneAnswer) { try { pris = android().phoneAnswer() !== false; } catch (e) { pris = false; } }
      yes.disabled = true;
      // Android n'a pas pris l'appel, ou ne répond pas : « Décrocher » revient, jamais grisé pour de bon tant que ça
      // sonne (revue des boutons du 04/12). Appel pris : l'écran change et ce bouton n'existe plus.
      setTimeout(function () {
        if (!document.body.contains(yes)) return;
        yes.disabled = false;
        gsmVisageGuetter(yes); // le visage aussi a droit à un autre essai (relecture du 24/12)
      }, pris ? 5000 : 1500);
    });
    // Un seul bouton (Tanguy, 20/11), Mamie ne refuse pas l'appel par erreur ; sauf si la famille a mis « Refuser » (31/12).
    // Un appel qu'elle ne prend pas finit en carte « … a essayé de vous appeler ».
    callScreen.appendChild(yes);
    if (gsm) gsm.refus = !gsm.rappel && !gsm.dessus && refusPossible();
    if (gsm && gsm.refus) { callScreen.classList.add('avec-refus'); callScreen.appendChild(boutonRefuser()); }
    if (android() && android().ring) android().ring(true);
    // Décrocher en regardant l'écran, comme pour un appel vidéo (Tanguy, 11/12 : appel par téléphone de 22 h 23, il
    // était devant la tablette, 20 s de sonnerie, pas décroché). La sonnerie d'un appel par téléphone ne regardait
    // PAS la caméra : seul le bouton décrochait. Maintenant la même surveillance que pour un envoi ou un rappel
    // (appels.js, papoteWatchPresence : visage bien en face 1,2 s) touche « Décrocher » à sa place. Sans caméra ou
    // sans détecteur : le bouton, comme avant. Une ligne au journal de la tablette à la fin (« Visage (sonnerie
    // téléphone) : … »).
    gsmVisageGuetter(yes);
  }
  // « Refuser » un appel qui sonne (Tanguy, 31/12), mis par la famille : options.refuser. Jamais autour d'un SOS (un proche
  // qui rappelle est la réponse au SOS) ni pour le rappel possible du 15 (gsm.rappel).
  function refusPossible() {
    return options.refuser === true && !sosEtat && !sosARelancer;
  }
  // Le même bouton que #ring-refuse (tablette.html).
  function boutonRefuser() {
    var non = el2('button', 'call-refus', '');
    non.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08a.956.956 0 0 1-.29-.7c0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.11-.7-.28a11.27 11.27 0 0 0-2.67-1.85.996.996 0 0 1-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z"/></svg><span>Refuser</span>';
    var depuis = Date.now();
    on(non, 'click', function () {
      if (Date.now() - depuis < 1000) return; // un doigt déjà parti ailleurs ne refuse pas l'appel qui vient d'arriver
      noterAppel('Appel de ' + (gsm ? gsm.who : 'un proche') + ' : « Refuser » touché');
      non.disabled = true;
      raccrochage = 0;
      gsmHangup(); // Android refuse l'appel et le dit (« fin ») : l'écran se ferme comme pour un appel manqué
      setTimeout(function () { non.disabled = false; }, 1500);
    });
    return non;
  }
  function quitterInternet() {
    noterAppel('Rappel possible du 15 : l’appel par internet est arrêté');
    if (sosEtat) sosFini(); // le SOS par internet ne passe pas au proche suivant
    try { if (window.papoteAppelsReset) window.papoteAppelsReset(); } catch (e) { }
  }

  // Le SAMU rappelle. Vrai : tout est fait ici ; faux : la sonnerie suit son cours ordinaire (onGsm).
  // Pendant un SOS, un proche qui rappelle sonne de la même façon par-dessus l'appel en ligne (peut-être un répondeur).
  function rappel15Sonne(etat) {
    if (gsm && (gsm.rappel || gsm.dessus)) { gsmSurveiller(); return true; } // redit par Android : la sonnerie est déjà à l'écran
    noterAppel((etat.rappel ? 'Rappel possible du 15' : 'SOS : ' + (etat.name || 'un proche') + ' rappelle') + (etat.enPlus ? ' pendant un appel' : etatAppelsInternet() ? ' pendant un appel par internet' : ''));
    if (gsm) {
      clearTimeout(gsm.timer);
      clearTimeout(gsmVeille);
      clearTimeout(sosReponseSure);
      gsmVisageStop();
      if (etat.enPlus) gsmDessous = gsm;
      else if (gsm.sos) return false; // SOS en train d'appeler un proche : règle ordinaire de onGsm
      else if (!gsm.sortant) essaiAppel(gsm.uid, gsm.name); // Julie sonnait : sa carte « a essayé de vous appeler »
      gsm = null;
    }
    // Un appel vidéo qui sonne encore laisse la place ; déjà décroché, il continue dessous jusqu'à « Décrocher ».
    if (etatAppelsInternet() === 'sonne') quitterInternet();
    // Abonnement en pause ou tablette verrouillée : levés le temps de l'appel, comme pour le SOS.
    if (perdue) { window.papoteSosEnCours = true; afficherVerrou(); }
    else if (pausedStatut && Date.now() >= sosJusqua) leverPausePourSos(true);
    return false;
  }

  // Le SAMU a raccroché avant « Décrocher » : la conversation d'avant revient à l'écran, elle n'a jamais été coupée.
  function rappel15Manque() {
    noterAppel((gsm && gsm.dessus ? 'SOS : ' + gsm.who + ' qui rappelait n’est pas décroché' : 'Rappel possible du 15 pas décroché') + ', la conversation continue');
    if (gsm && gsm.dessus) noterEssai(gsm.uid, gsm.name); // « Julie a essayé de vous appeler » ; le SOS, lui, continue
    gsmVisageStop();
    clearTimeout(gsmVeille);
    gsm = gsmDessous;
    gsmDessous = null;
    if (android() && android().ring) android().ring(false);
    if (!gsm) { closeCallScreen(); return; } // page relancée entre-temps : Android redit la conversation juste après
    renderCall('connected', 'En ligne avec ' + gsm.who, EN_LIGNE, gsm.uid, gsm.name);
    sosArmerReponseSure();
    gsmSurveiller();
  }

  // La conversation d'avant est finie : par le proche (le SAMU sonne encore), ou parce que Mamie a pris le SAMU.
  function finDessous(etat) {
    var avant = gsmDessous;
    gsmDessous = null;
    if (!avant) return;
    var repondu = avant.enLigne && !avant.messagerie && (!avant.sos || Date.now() - avant.enLigneDepuis >= SOS_REPONDU_MS);
    noterAppelSim(avant, etat, repondu);
    if (avant.sos && sosEtat) {
      sosFini();
      if (!repondu && !avant.arrete) sosARelancer = Date.now(); // le SAMU pas décroché non plus : le SOS repart
    }
  }

  // Android libère la ligne pour un proche qui rappelle (AppelGsm.laisserLaPlace) : la chaîne du SOS s'arrête, son appel
  // sonne dans la seconde. S'il a raccroché entre-temps, le SOS repart de lui-même.
  var SOS_PLACE_MS = 8000;
  var sosPlace = null;
  function sosLaisserPlace(name, par) {
    noterAppel('SOS : ' + (name || 'un proche') + ' rappelle ' + par + ' pendant le SOS, plus aucun proche appelé');
    if (gsm) clearTimeout(gsm.timer);
    clearTimeout(gsmVeille);
    clearTimeout(sosEntreTours);
    sosEntreTours = null;
    gsm = null;
    sosFini();
    sosARelancer = Date.now();
  }
  function sosAttendreRappel(etat) {
    if (!gsm || !gsm.sos || !gsm.sortant || gsm.enLigne) return;
    var uid = gsm.uid, nom = gsm.name;
    sosLaisserPlace(etat.name, 'par téléphone');
    renderCall('starting', (etat.name || 'Un proche') + ' vous appelle…', '', etat.uid || uid, etat.name || nom);
    clearTimeout(sosPlace);
    sosPlace = setTimeout(function () {
      if (gsm || !sosARelancer) return;
      noterAppel('SOS : l’appel du proche n’est pas arrivé, le SOS repart');
      closeCallScreen();
      sosRelancerApresAppelManque();
    }, SOS_PLACE_MS);
  }
  // Un proche appelle en vidéo pendant que le SOS cherche quelqu'un (appels.js) : le SOS lui laisse la place. Vrai si
  // la visio peut sonner ; faux si quelqu'un est déjà en ligne au téléphone.
  function visioPossible() {
    return !gsm || !!(gsm.sos && gsm.sortant && !gsm.enLigne && !gsm.messagerie);
  }
  function sosPlaceVisio(name) {
    if (sosEtat && sosEssai && !gsm) { // SOS par internet, pas encore décroché (tablette sur la box)
      sosLaisserPlace(name, 'en vidéo'); // l'essai par internet s'arrête avec le SOS (sosFini)
      outCall = null;
      closeCallScreen();
      return;
    }
    if (!sosEtat || sosEtat.phase !== 'tel' || !visioPossible()) return;
    var enCours = !!gsm;
    sosLaisserPlace(name, 'en vidéo');
    if (enCours) { try { android().phoneHangup(); } catch (e) { } }
    closeCallScreen();
  }

  // SOS, quelqu'un déjà en ligne, un proche rappelle : « Décrocher » seulement (Tanguy, 30/12). Mamie est devant la
  // tablette, son visage aurait raccroché le premier sans qu'elle ait rien choisi. Le SAMU, lui, garde le visage.
  function gsmVisageGuetter(yes) {
    gsmVisageStop();
    if (gsm && (gsm.auDoigt || gsm.refus)) return; // « Refuser » à l'écran : c'est elle qui choisit, au doigt
    if (typeof window.papoteWatchPresence === 'function') {
      try {
        gsmVisage = window.papoteWatchPresence(function () {
          if (gsm && !gsm.sortant && !gsm.enLigne && document.body.contains(yes) && !yes.disabled) yes.click();
        }, 'sonnerie téléphone');
      } catch (e) { gsmVisage = null; }
    }
  }
  var gsmVisage = null;
  function gsmVisageStop() {
    var stop = gsmVisage;
    gsmVisage = null;
    try { if (typeof stop === 'function') stop(); } catch (e) { }
  }

  function onGsm(etat) {
    etat = etat || {};
    var e = etat.etat;
    if (!e) return;
    if (e === 'place') { sosAttendreRappel(etat); return; }
    if (etat.dessous) { if (e === 'fin') finDessous(etat); return; }
    if (e === 'fin' && etat.enPlus) { rappel15Manque(); return; }
    // Un proche a appelé pendant un autre appel par téléphone : Android l'a refusé (occupé), on garde la trace.
    if (e === 'refuse') { appelEcarte(etat.uid, etat.name, etat); return; }
    if (e === 'sonne') {
      if ((etat.rappel || etat.enPlus) && rappel15Sonne(etat)) return;
      clearTimeout(sosPlace);
      // Décompte du SOS en cours (Tanguy, 19/11) : le proche qui appelle est décroché par Mamie, le SOS est
      // annulé proprement (il ne part pas) et l'appel s'affiche normalement.
      if (!gsm && sosDecompteEnCours()) sosAnnulerParAppel(etat.name || '', 'par téléphone');
      // Un proche rappelle pendant la chaîne du SOS, entre deux appels (la ligne est libre, sinon Android l'aurait
      // refusé) : c'est la réponse au SOS. Avant (journée de Mamie rejouée, 2e passe, 10/12), sa sonnerie était
      // recouverte toutes les 500 ms par « SOS : on appelle Julie… », la tablette essayait d'appeler Julie qui
      // l'appelait, puis passait à Marc : Mamie ne pouvait pas décrocher. Son appel s'affiche, la chaîne s'arrête ;
      // pas décroché, le SOS repart par un nouveau décompte (comme pendant le décompte, Tanguy 27/11).
      if (gsm && gsm.sos && gsm.sortant && !gsm.enLigne) {
        noterAppel('SOS : ' + (etat.name || 'un proche') + ' rappelle pendant le SOS, son appel est affiché, plus aucun proche appelé');
        clearTimeout(gsm.timer);
        clearTimeout(gsmVeille);
        gsm = null;
        sosFini();
        sosARelancer = Date.now();
      }
      // Pareil pendant les 5 s entre les deux tours du SOS (Tanguy, 11/12).
      if (!gsm && sosEntreTours && sosEtat && sosEtat.phase === 'tel') {
        noterAppel('SOS : ' + (etat.name || 'un proche') + ' rappelle entre deux tours, son appel est affiché, plus aucun proche appelé');
        clearTimeout(sosEntreTours);
        sosEntreTours = null;
        sosFini();
        sosARelancer = Date.now();
      }
      // Déjà en visio par internet : pas de deuxième appel par-dessus, le proche entend « occupé ».
      if (!gsm && !etat.rappel && ((($('call-view') && isShown('call-view')) || ($('call-ring') && isShown('call-ring'))))) {
        gsmHangup();
        appelEcarte(etat.uid, etat.name, etat);
        return;
      }
      if (!gsm) gsm = { uid: etat.uid || null, name: etat.name || '', sortant: false, enLigne: false, timer: null, who: etat.name || 'Un proche', rappel: !!etat.rappel, dessus: !!etat.enPlus && !etat.rappel };
      // Redit sans enPlus quand la conversation d'avant est finie : plus personne à couper, le visage décroche de nouveau.
      gsm.auDoigt = !!etat.enPlus && !etat.rappel;
      showGsmRing(etat);
      gsmSurveiller();
      return;
    }
    gsmVisageStop(); // ça ne sonne plus (décroché, manqué, raccroché) : la caméra de la sonnerie s'éteint
    if (!gsm) {
      // Appel lancé sans nous (page rechargée pendant l'appel) : on reprend l'écran.
      if (e === 'fin') return;
      // Appel du 15 en cours avant la relance (Android le dit, AppelGsm.publier) : il reste un appel du 15.
      if (etat.urgence) {
        gsm = { uid: null, name: '', tel: '15', sortant: true, urgence: true, enLigne: false, timer: null, onEnd: finUrgence,
          who: 'le 15', sos: false, depart: 0 };
      }
      // Appel SIM d'un SOS en cours avant la relance : il reste un appel de SOS (A47).
      else if (reprendreAppelSos(etat)) return;
      if (!gsm) gsm = { uid: etat.uid || null, name: etat.name || '', sortant: !!etat.sortant, enLigne: false, timer: null, who: etat.name || 'votre proche', rappel: !!etat.rappel };
    }
    if (e === 'fin' && gsm.sortant && gsm.tel && etat.numero && !gsm.urgence && !memeNumero(etat.numero, gsm.tel)) {
      // Android répète la fin de l'appel d'avant (DISCONNECTED puis onCallRemoved) : pas celle de celui-ci
      // (SOS : l'appel suivant est déjà parti).
      return;
    }
    if (e === 'appel') {
      // Android dit seulement que l'appel part, pas qu'il sonne : « ça sonne chez Tanguy » s'affichait alors que l'opérateur
      // bloquait la ligne (T-004, 31/12).
      if (gsm.sos) renderSos('ringing', 'SOS : on appelle ' + gsm.who + '…', gsm.uid, gsm.name);
      else renderCall('ringing', 'Ça sonne…', gsm.urgence ? 'Le 15 (SAMU)' : 'Chez ' + gsm.who, gsm.uid, gsm.name);
      gsmSurveiller();
    } else if (e === 'enLigne') {
      if (gsm.rappel || gsm.dessus) {
        finDessous(etat); // Android raccroche la conversation d'avant
        if (sosEtat) { noterAppel('SOS : ' + (gsm.rappel ? 'rappel possible du 15' : gsm.who) + ' décroché, plus d’appel aux proches'); sosFini(); }
      }
      if (gsm.messagerie) return; // déjà reconnue comme messagerie directe : on attend la fin de l'appel
      if (gsm.sortant && !gsm.urgence && !gsm.enLigne && gsm.depart && Date.now() - gsm.depart < delaiMessagerie()) {
        // Décroché avant même d'avoir pu sonner : messagerie d'un téléphone éteint ou sans réseau.
        clearTimeout(gsm.timer);
        gsm.messagerie = true;
        noterAppel((gsm.sos ? 'SOS : ' : 'Appel : ') + gsm.who + ' « en ligne » en ' + ((Date.now() - gsm.depart) / 1000).toFixed(1) + ' s, messagerie directe, raccroché' + (gsm.sos ? ', proche suivant' : ''));
        raccrochage = 0;
        gsmHangup();
        gsmSurveiller();
        return;
      }
      clearTimeout(gsm.timer);
      if (!gsm.enLigne) {
        gsm.enLigneDepuis = Date.now();
        if (gsm.sos) sosNoter({ enLigneDepuis: gsm.enLigneDepuis });
      }
      gsm.enLigne = true;
      sosArmerReponseSure();
      // Mamie a décroché un proche qui la rappelait : le SOS a sa réponse, il ne repart pas après la conversation.
      if (!gsm.sortant && sosEtat) { noterAppel('SOS : ' + gsm.who + ' rappelle et Mamie décroche, le SOS est fini'); sosFini(); }
      // Appel parti de la tablette (SOS ou ordinaire) : c'est peut-être une messagerie, pas de « a répondu » ici.
      appelAbouti(gsm.uid, gsm.name, !!gsm.sos || !!gsm.sortant);
      if (android() && android().ring) android().ring(false);
      if (gsm.rappel) renderCall('connected', 'En ligne', RAPPEL_15);
      else renderCall('connected', 'En ligne avec ' + gsm.who, EN_LIGNE, gsm.uid, gsm.name);
      gsmSurveiller();
    } else if (e === 'fin') {
      // SOS : la messagerie du proche « décroche » aussi (STATE_ACTIVE) ; seul un appel resté en ligne
      // au moins 2 min 15 compte comme une vraie réponse, sinon la chaîne passe au proche suivant.
      var repondu = gsm.enLigne && (!gsm.sos || Date.now() - gsm.enLigneDepuis >= SOS_REPONDU_MS);
      var who = gsm.who;
      noterAppelSim(gsm, etat, repondu);
      if (gsm.sos && gsm.enLigne && !repondu) sosNoterMessagerie(gsm);
      if (gsm.sos && sosEtat && !sosEtat.joint && sosAppelPasse(gsm, etat)) sosNoter({ joint: true });
      if (repondu) {
        gsmFinish('Appel terminé', '', false, true);
      } else if (!gsm.sortant) {
        essaiAppel(gsm.uid, gsm.name || etat.name);
        if (gsm.rappel) gsmFinish('Appel manqué', RAPPEL_15, false, false);
        else gsmFinish(who + ' a appelé', '', false, false);
      } else if (etat.cause === 'occupe') {
        gsmFinish(who + ' est déjà en ligne', 'Réessayez dans un moment.', true, false);
      } else if (etat.cause === 'erreur') {
        gsmFinish('L’appel n’a pas pu partir', 'Réessayez dans un moment.', true, false);
      } else {
        gsmFinish(who + ' n’a pas pu répondre', 'Réessayez dans un moment.', true, false);
      }
    }
  }

  // Appel par la carte SIM fini : noté pour la cloche des proches (appels.js, papoteNoterAppelSim). Pas les appels du
  // SOS (ligne SOS à part), ni un appel qui n'a pas pu partir (erreur), ni une messagerie directe (= pas répondu).
  function noterAppelSim(g, etat, repondu) {
    try {
      if (!g || g.sos || !g.uid || typeof window.papoteNoterAppelSim !== 'function') return;
      if (g.sortant && etat && etat.cause === 'erreur') return;
      window.papoteNoterAppelSim({ sortant: !!g.sortant, uid: g.uid, nom: g.name || etat.name || '', repondu: !!repondu && !g.messagerie });
    } catch (e) { }
  }

  // La page vient de (re)démarrer pendant un appel téléphone : l'écran d'appel revient.
  function resumeGsm() {
    // Un SOS en route avant la relance reprend là où il en était (A47), son appel SIM compris.
    try { if (reprendreSos()) return; } catch (e) { }
    try {
      if (!android() || !android().phoneState) return;
      var etat = JSON.parse(android().phoneState() || '{}');
      if (etat && etat.etat && etat.etat !== 'fin') onGsm(etat);
    } catch (e) { }
  }

  function startCall(uid, name) {
    decrocheA = Date.now(); // lancé par un appui : « Raccrocher » apparaît sous le doigt (ex. « Appeler Julie »)
    // Par téléphone (carte SIM) dès que le proche a donné son numéro ; sinon par internet, comme avant.
    var p = uid ? personOf(uid) : null;
    if (p && p.tel && gsmReady()) { startGsmCall(uid, name, p.tel); return; }
    if (!callApiReady()) {
      if (sansInternet()) renderCall('failed', 'Pas de connexion', 'Réessayez un peu plus tard.', uid, name);
      else renderCall('failed', 'L’appel n’est pas encore disponible', 'Réessayez dans un moment.', uid, name);
      setTimeout(closeCallScreen, 4000);
      return;
    }
    var who = name || 'la famille';
    renderCall('starting', 'Appel vers ' + who + '…', '', uid, name);
    var finished = false, departMax = null;
    // Fin d'appel : message 4 s, puis l'accueil (appel terminé) ou la liste des personnes
    // (pas de réponse, occupé, échec) pour en appeler une autre.
    function finish(title, sub, backToList) {
      if (finished) return;
      finished = true;
      clearTimeout(departMax);
      renderCall('ended', title, sub, uid, name);
      setTimeout(function () {
        outCall = null;
        if (backToList && CALL_MODE === 'personne') showPickerApresAppel();
        else closeCallScreen();
      }, 4000);
    }
    // Sans internet, l'appel n'atteint personne : dit tout de suite. Annoncé présent mais muet : dit au bout de 25 s.
    // Avant (relecture du 30/12), « Appel vers Julie… » restait 3 minutes, puis l'accueil revenait sans un mot.
    if (sansInternet()) { finish('Pas de connexion', 'Réessayez un peu plus tard.', true); return; }
    var laisse = null;
    departMax = setTimeout(function () {
      if (finished || outCall !== laisse) return;
      finish('L’appel n’a pas pu partir', 'Réessayez un peu plus tard.', true);
      if (laisse && laisse.hangup) { try { laisse.hangup(); } catch (e) { } }
    }, 25000);
    try {
      laisse = outCall = window.papoteCallFamily({
        to: uid || null,
        toName: name || null,
        onState: function (state, info) {
          info = info || {};
          clearTimeout(departMax);
          if (liaisonAppel(state)) return;
          if (state === 'ringing') {
            renderCall('ringing', 'Ça sonne…', uid ? 'Chez ' + who : (info.names && info.names.length ? 'Chez ' + info.names.join(', ') : 'Chez toute la famille'), uid, name);
          } else if (state === 'connected') {
            appelAbouti(info.uid || uid, info.name || name);
            renderCall('connected', 'En ligne avec ' + (info.name || who), EN_LIGNE, uid || null, info.name || name, info.face);
          } else if (state === 'ended') {
            finish('Appel terminé', '');
          } else if (state === 'missed') {
            finish(uid ? who + ' n’a pas pu répondre' : 'Personne n’a répondu', '', true);
            // « Un message lui dit… » seulement quand le serveur a bien reçu l'appel (Tanguy, 25/12). Sans confirmation
            // (réseau coupé pendant la sonnerie), rien n'est promis à Mamie. Refusé par le proche : déjà reçu (pas de note).
            var fini = outCall;
            (info.note || Promise.resolve(true)).then(function (recu) {
              if (recu && outCall === fini && /state-ended/.test(callScreen.className)) callScreen.appendChild(el2('p', 'call-sub', 'Un message lui dit que vous avez appelé.'));
            });
          } else if (state === 'busy') {
            finish(uid ? who + ' est déjà en ligne' : 'Occupé', 'Réessayez dans un moment.', true);
          } else if (state === 'failed') {
            finish('L’appel n’a pas pu partir', 'Réessayez un peu plus tard.', true);
          }
        }
      });
    } catch (e) {
      finish('L’appel n’a pas pu partir', 'Réessayez dans un moment.');
    }
  }

  function sansInternet() {
    try { return JSON.parse(android().wifiStatus()).internet === false; } catch (e) { return false; }
  }

  // ---------- Accueil « Proches à appeler » (14/12) ----------
  // 2e accueil, choisi par la famille dans l'appli (families/{fid}.options.accueil = 'visages', lu par Sync.java).
  // Sans ce réglage, rien ne change. À gauche les proches qu'on peut appeler (les mêmes que « Qui voulez-vous
  // appeler ? », dans l'ordre d'appel), deux à la fois, avec une flèche de chaque côté ; un toucher sur un visage
  // appelle tout de suite. À droite la photo ; en bas un bandeau avec la météo, l'heure, la date et « Jeux »
  // (tablette.css, #view-home.visages). Personne à appeler, ou « Je cherche le réseau… » : l'accueil habituel.
  var VISAGES_PAR_PAGE = 2;
  var VISAGES_RETOUR_MS = 60000; // la liste revient à ses deux premiers visages après 1 minute sans toucher
  var visagesPage = 0, visagesVu = '', visagesTimer = null;
  function accueilVisages() {
    return !!options && options.accueil === 'visages' && appelables().length > 0 && !document.body.classList.contains('sans-reseau-actif');
  }
  function majAccueil() {
    var home = $('view-home');
    var left = home && home.querySelector('.home-left');
    if (!left) return;
    var box = $('home-visages'), bande = $('home-bande');
    if (!accueilVisages()) {
      if (!box && !bande) return;
      if (box) box.parentNode.removeChild(box);
      if (bande) bande.parentNode.removeChild(bande);
      home.classList.remove('visages', 'sans-jeux', 'avec-anniv');
      visagesVu = ''; visagesPage = 0; accueilVu = '';
      return;
    }
    var tous = appelables();
    // Ceux qui ont essayé d'appeler aujourd'hui passent devant, comme dans « Qui voulez-vous appeler ? ».
    var essais = aRappeler(), heures = {};
    for (var k = essais.length - 1; k >= 0; k--) {
      tous.splice(tous.indexOf(essais[k].p), 1);
      tous.unshift(essais[k].p);
      heures[essais[k].p.uid || essais[k].p.name] = essais[k].a;
    }
    var pages = Math.max(1, Math.ceil(tous.length / VISAGES_PAR_PAGE));
    if (visagesPage >= pages) visagesPage = 0;
    var jeux = document.querySelector('#view-home .jeux-btn');
    var anniv = $('bday-banner');
    home.classList.add('visages');
    home.classList.toggle('sans-jeux', !jeux || jeux.hasAttribute('hidden'));
    home.classList.toggle('avec-anniv', !!anniv && !anniv.hasAttribute('hidden'));
    var list = tous.slice(visagesPage * VISAGES_PAR_PAGE, visagesPage * VISAGES_PAR_PAGE + VISAGES_PAR_PAGE);
    var sig = visagesPage + '/' + pages + '|' + home.className;
    for (var i = 0; i < list.length; i++) {
      var cle = list[i].uid || list[i].name;
      sig += '|' + cle + ':' + list[i].name + ':' + String(faces[list[i].uid] || '').length + ':' + (heures[cle] || '');
    }
    if (box && sig === visagesVu) return;
    visagesVu = sig;
    if (!bande) { bande = el2('div', ''); bande.id = 'home-bande'; home.appendChild(bande); }
    if (!box) {
      box = el2('div', ''); box.id = 'home-visages';
      // Sous le SOS, qui garde sa place en haut de la colonne.
      var sos = $('sos-btn');
      left.insertBefore(box, sos && sos.parentNode === left ? sos.nextSibling : left.firstChild);
    }
    box.innerHTML = '';
    box.appendChild(el2('p', 'hv-titre', 'Touchez un visage pour appeler'));
    var rangee = el2('div', 'hv-rangee'), noms = [];
    if (pages > 1) rangee.appendChild(flecheVisages(-1, visagesPage === 0));
    for (var n = 0; n < list.length; n++) {
      (function (p) {
        var b = el2('button', 'hv-carte');
        b.appendChild(faceEl(p.uid, p.name, 'hv-photo'));
        var nom = el2('span', 'hv-nom', p.name);
        b.appendChild(nom);
        noms.push(nom);
        var quand = heures[p.uid || p.name];
        if (quand) b.appendChild(el2('span', 'hv-essai', heureSure() ? 'vous a appelé à ' + heureEssai(quand) : 'vous a appelé'));
        on(b, 'click', function () {
          // Le doigt déjà parti (accueil tout juste revenu sous lui) n'appelle personne : la carte bouge, c'est tout.
          if (tropTot('visages', b)) return;
          visagesPage = 0;
          startCall(p.uid, p.name);
        });
        rangee.appendChild(b);
      })(list[n]);
    }
    // Au bout de la liste, la flèche est cachée mais garde sa place : les visages ne bougent pas.
    if (pages > 1) rangee.appendChild(flecheVisages(1, visagesPage >= pages - 1));
    box.appendChild(rangee);
    if (pages > 1) {
      var points = el2('div', 'hv-points');
      for (var q = 0; q < pages; q++) points.appendChild(el2('i', q === visagesPage ? 'ici' : ''));
      box.appendChild(points);
    }
    // Un prénom ne se coupe jamais au milieu : il rapetisse jusqu'à tenir, et les deux prennent la même taille.
    var petite = 0;
    for (var m = 0; m < noms.length; m++) { var t = ajusterNom(noms[m]); if (t && (!petite || t < petite)) petite = t; }
    if (petite) for (var r = 0; r < noms.length; r++) noms[r].style.fontSize = petite + 'px';
    accueilVu = '';
  }
  function flecheVisages(sens, cachee) {
    var b = el2('button', 'hv-fleche' + (cachee ? ' cachee' : ''));
    b.setAttribute('aria-label', sens < 0 ? 'Personnes précédentes' : 'Personnes suivantes');
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + (sens < 0 ? 'M15 4 7 12l8 8' : 'M9 4l8 8-8 8') + '"/></svg>';
    b.disabled = !!cachee;
    on(b, 'click', function () {
      visagesPage += sens;
      majAccueil();
      clearTimeout(visagesTimer);
      visagesTimer = setTimeout(function () { if (visagesPage) { visagesPage = 0; majAccueil(); } }, VISAGES_RETOUR_MS);
    });
    return b;
  }

  function setupCallButton() {
    var b = el2('button', 'big-btn call-btn');
    b.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z"/></svg>' +
      '<span>Appeler</span>';
    on(b, 'click', onCallButton);
    document.querySelector('#view-home .home-left').appendChild(b);
    majBoutonAppeler();
    setupSosButton();
  }

  // ---------- SOS famille ----------
  // Un seul appui : « J'appelle toute la famille… », et l'appel part de lui-même au bout de
  // 5 secondes ; « Annuler » rattrape un appui par erreur. Toute la famille sonne en même temps,
  // le premier qui décroche a l'appel. Personne ne répond : un 2e essai, puis la famille reçoit
  // « Mamie a appuyé sur SOS » (serveur). Bouton affiché seulement si la famille l'a activé (options.sos)
  // et qu'au moins un proche est dans la famille (sosVisible).
  var SOS_DELAY_S = 5;
  var sosTimer = null;

  function setupSosButton() {
    var b = el2('button', 'big-btn sos-btn');
    b.id = 'sos-btn';
    b.setAttribute('hidden', '');
    b.innerHTML = BOUEE +
      '<span>SOS</span>';
    on(b, 'click', showSosCountdown);
    // En haut, au milieu : loin d'« Appeler », et pas sous les doigts qui attrapent la tablette par le bord.
    var left = document.querySelector('#view-home .home-left');
    left.insertBefore(b, left.firstChild);
  }

  // Pas de SOS tant qu'aucun proche n'est dans la famille (audit mise en route 12/11, M6, décision de Tanguy) :
  // personne ne serait prévenu, alors que l'écran finirait par dire « La famille est prévenue ». Le bouton
  // apparaît dès qu'un proche arrive (people : proches actifs, ni tablette ni demande en attente, Sync.java).
  // Avant la première liste des proches (démarrage), on suit le seul réglage de la famille.
  var prochesLus = false;
  function sosVisible() {
    return !!options.sos && (!prochesLus || people.length > 0);
  }

  function showSosButton() {
    var b = $('sos-btn');
    if (b) show(b, sosVisible());
    var p = pauseScreen && pauseScreen.querySelector('.pause-sos');
    if (p) show(p, sosVisible());
    afficherVerrou(); // le SOS de l'écran verrouillé suit le même réglage
  }

  // ---------- SOS qui survit à une relance (A47, décision de Tanguy 12/11) ----------
  // La chaîne du SOS vit dans la page : un rechargement (chien de garde Gardien.java, onRenderProcessGone,
  // relance de Papote) la perdait, et l'appel en cours redevenait un appel ordinaire. Où elle en est est
  // donc gardé dans la page (localStorage, qui survit à une relance de Papote) et repris au démarrage
  // s'il a bougé il y a moins de 5 minutes : décompte, proche en cours d'appel (proche suivant ensuite),
  // appel par internet, attente du réseau téléphonique.
  //   papote.sos    { debut, maj, phase: decompte|tel|internet|attente-gsm|attente-reseau, liste, index, essai, sms,
  //                   enLigneDepuis, attendreGsm, verrou }
  //   papote.sosSms heure du dernier SMS de SOS parti : pas de deuxième SMS dans les 10 minutes
  //                 (appuis répétés), mais les appels repartent quand même.
  var SOS_CLE = 'papote.sos', SOS_SMS_CLE = 'papote.sosSms';
  var SOS_REPRISE_MS = 5 * 60000;
  var SOS_SMS_PAUSE_MS = 10 * 60000;
  // Pas de réseau téléphonique (carte SIM présente) : l'appel par internet a 15 s pour être décroché,
  // puis la tablette passe aux appels par la carte SIM dès que le réseau téléphonique revient, pendant
  // 10 minutes au plus après l'appui.
  var SOS_INTERNET_MS = 15000;
  // Personne n'a répondu (Tanguy, 27/11) : l'écran de fin lui dit quoi faire, et reste plus longtemps.
  var SOS_SI_GRAVE = 'Si c’est grave, appelez le 15 avec un téléphone.';
  // Tablette sur la box, internet coupé (30/12). Le voisin : un téléphone fixe passe souvent par la même box, coupé aussi.
  var SOS_BOX_FAIRE = 'Appelez votre famille avec un téléphone, ou demandez à un voisin.';
  // Personne n'a répondu au SOS (ap16, Tanguy 18/12) : « Appeler le 15 » en grand et en rouge en haut, « Fermer » en bas,
  // sans confirmation. Le 15 (SAMU) plutôt que le 18 : malaise, chute, douleur.
  // Sans carte SIM, pas de bouton : la phrase « Si c'est grave, appelez le 15 avec un téléphone. » reste.
  // Il se ferme par « Fermer », ou tout seul au bout de 2 minutes (Tanguy, 24/12), jamais autrement : resté ouvert, aucun
  // rappel ne sonnait et l'écran restait allumé la nuit. Un rappel arrivé entre-temps s'affiche à la fermeture.
  var URGENCE_GARDE_MS = 800; // un doigt resté posé sur l'écran d'avant ne touche pas « Appeler le 15 »
  var URGENCE_DUREE_MS = 2 * 60000;
  var urgenceTextes = null; // { title, sub } de l'écran affiché, pour le remettre après l'appel manqué d'un proche
  var urgenceTimer = null;
  function urgenceSeFerme() {
    if (!urgenceTextes || !/\bsos-urgence\b/.test(callScreen.className)) return; // le 15 ou un proche en ligne
    if (inCall()) { urgenceTimer = setTimeout(urgenceSeFerme, 1000); return; }
    closeCallScreen();
  }
  // attente : le SOS n'est pas fini (la tablette réessaie, voir sosPasParti), les 2 minutes ne comptent pas encore.
  // sansInternet : { titre, panne }, les mots de la tablette sans carte SIM (titre vide : le même titre).
  function sosEcranUrgence(title, sub, attente, sansInternet) {
    urgenceTextes = { title: title, sub: sub, attente: attente === true, sansInternet: sansInternet };
    clearTimeout(urgenceTimer);
    // Un proche rappelle : son « Décrocher » (ou « En ligne ») reste, cet écran attend la fin de l'appel (gsmFinish).
    if (gsm && !gsm.sortant) return;
    if (!attente) urgenceTimer = setTimeout(urgenceSeFerme, URGENCE_DUREE_MS);
    var carte = simPresente() && !!(android() && android().phoneEmergency);
    // Bouton du 15 enlevé par la famille (options.quinze === false, Tanguy, 28/12) : comme sans carte SIM, la phrase reste.
    var sim = options.quinze !== false && carte;
    // Rien ne part, et pas de carte SIM (tablette sur la box) : quoi faire d'abord, la panne ensuite.
    var box = !carte && sansInternet;
    renderCall('ended', box && box.titre ? box.titre : title, sim ? sub : box ? SOS_BOX_FAIRE : sub + ' ' + SOS_SI_GRAVE);
    callScreen.className += ' sos-urgence';
    if (box) {
      callScreen.className += ' sos-box';
      callScreen.appendChild(el2('p', 'sos-box-15', SOS_SI_GRAVE));
      callScreen.appendChild(el2('p', 'sos-box-panne', box.panne));
    }
    var montre = Date.now();
    var boutons = el2('div', 'urgence-boutons');
    if (sim) {
      var b15 = el2('button', 'urgence-15');
      b15.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z"/></svg><span>Appeler le 15</span>';
      on(b15, 'click', function () { if (Date.now() - montre >= URGENCE_GARDE_MS) appelerUrgence(0); });
      boutons.appendChild(b15);
    }
    var fermer = el2('button', 'urgence-fermer', 'Fermer');
    on(fermer, 'click', function () { if (Date.now() - montre >= URGENCE_GARDE_MS) closeCallScreen(); });
    boutons.appendChild(fermer);
    callScreen.appendChild(boutons);
  }

  // Le 15 par la carte SIM (Papote est l'application Téléphone : Android le laisse partir sans écran à lui, même
  // forfait épuisé ou réseau « urgences seulement »). Jamais raccroché tout seul : ni délai sans réponse, ni
  // « messagerie » (un message d'accueil enregistré décroche vite), ni pause de l'abonnement.
  // L'appel d'avant se termine encore côté Android (onCallRemoved) : quelques essais, 500 ms d'écart.
  var URGENCE_ESSAIS = 10;
  function appelerUrgence(essai) {
    if (gsm) return;
    essai = essai || 0;
    if (!essai) sosLacherEssai(); // un essai du SOS en cours ne passe pas par-dessus l'appel du 15
    var parti = false;
    try { parti = !!(android() && android().phoneEmergency && android().phoneEmergency()); } catch (e) { parti = false; }
    if (!parti && essai < URGENCE_ESSAIS) {
      if (!essai) renderCall('starting', 'Appel du 15…', 'Le 15 (SAMU)');
      setTimeout(function () { appelerUrgence(essai + 1); }, 500);
      return;
    }
    noterAppel('SOS : Mamie appelle le 15' + (parti ? '' : ', appel pas parti'));
    if (!parti) { sosEcranUrgence('L’appel n’a pas pu partir', 'Réessayez.'); return; }
    gsm = { uid: null, name: '', tel: '15', sortant: true, urgence: true, enLigne: false, timer: null, onEnd: finUrgence,
      who: 'le 15', sos: false, depart: Date.now() };
    decrocheA = Date.now();
    renderCall('starting', 'Appel du 15…', 'Le 15 (SAMU)');
    gsmSurveiller();
  }

  function finUrgence(repondu) {
    if (!repondu) { sosEcranUrgence('Le 15 n’a pas répondu', 'Vous pouvez réessayer.'); return; }
    // Le 15 a répondu : le SOS qui attendait le réseau ne relance pas la chaîne (la ligne reste libre pour son rappel).
    if (sosEtat) { noterAppel('SOS : le 15 a répondu, plus d’appel aux proches'); sosFini(); }
    renderCall('ended', 'Appel terminé', '');
    setTimeout(function () { if (!gsm && /state-ended/.test(callScreen.className)) closeCallScreen(); }, 4000);
  }
  var SOS_ATTENTE_GSM_MS = 10 * 60000;
  var SOS_VEILLE_GSM_MS = 3000;
  var sosEtat = null;
  var sosVeilleGsm = null;
  var sosVeilleReseau = null; // voir sosPasParti

  function sosNoter(champs) {
    if (!sosEtat) sosEtat = { debut: Date.now() };
    for (var k in champs) if (Object.prototype.hasOwnProperty.call(champs, k)) sosEtat[k] = champs[k];
    sosEtat.maj = Date.now();
    try { localStorage.setItem(SOS_CLE, JSON.stringify(sosEtat)); } catch (e) { }
  }

  function sosFini() {
    sosEtat = null;
    sosEcranSonne = null;
    clearInterval(sosVeilleGsm);
    sosVeilleGsm = null;
    clearInterval(sosVeilleReseau);
    sosVeilleReseau = null;
    sosLacherEssai();
    try { localStorage.removeItem(SOS_CLE); } catch (e) { }
  }

  function sosLu() {
    try { return JSON.parse(localStorage.getItem(SOS_CLE) || 'null'); } catch (e) { return null; }
  }

  // Un SOS gardé encore valable (horloge revenue en arrière : il ne compte plus).
  function sosValable(e) {
    if (!e || !e.phase || !e.maj || !e.debut) return false;
    var now = Date.now();
    if (e.maj > now + 60000) return false;
    return e.phase === 'attente-gsm' || e.phase === 'attente-reseau' ? now - e.debut < SOS_ATTENTE_GSM_MS : now - e.maj < SOS_REPRISE_MS;
  }

  // Un seul message de fin par SOS (choix de Tanguy, 20/11) : le premier de ces trois événements envoie un
  // SMS aux proches qui ont reçu le SMS d'alerte, les suivants n'envoient plus rien.
  //   repondu  un appel du SOS est resté en ligne 2 min 15 (une messagerie raccroche seule à 2 min 07, mesuré
  //            sur T-003 : avant, la tablette ne sait pas si c'est un proche ou sa messagerie), ou un proche a
  //            décroché l'appel par internet ;
  //   arrete   Mamie a appuyé sur « Raccrocher » pendant le SOS ;
  //   pris     un proche a touché « Je m'en occupe » dans l'app (families/{fid}.sosPris, lu par Sync.java).
  //   papote.sosFin { debut, liste, sms, dit, pris } : gardé 30 min après l'appui, il survit à la fin de la
  //                 chaîne d'appels (un « Je m'en occupe » peut arriver après) et à une relance de la page.
  var SOS_FIN_CLE = 'papote.sosFin';
  var SOS_FIN_MS = 30 * 60000;
  var SOS_REPONSE_SURE_MS = 135000;
  var SOS_PRIS_AVANCE_MS = 2 * 60000; // horloges de la tablette et du serveur pas tout à fait d'accord
  var sosReponseSure = null;

  function sosSuiviLu() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(SOS_FIN_CLE) || 'null'); } catch (e) { s = null; }
    if (!s || !s.debut) return null;
    var now = Date.now();
    if (now < s.debut - 60000 || now - s.debut > SOS_FIN_MS) return null;
    return s;
  }

  function sosSuiviNoter(s) {
    try { localStorage.setItem(SOS_FIN_CLE, JSON.stringify(s)); } catch (e) { }
  }

  // Dit au reste de l'app (fiche de la tablette, lue par l'app famille) où en est le SOS.
  function sosSignaler(debut, fin, qui) {
    try {
      if (android() && android().sosSignaler) android().sosSignaler(JSON.stringify({ debut: debut, fin: fin || '', uid: (qui && qui.uid) || '', nom: (qui && qui.name) || '' }));
    } catch (e) { }
  }

  // Les appels du SOS partent : le suivi commence (le même SOS qui reprend après une attente garde le sien).
  function sosSuiviDemarrer(liste) {
    var debut = (sosEtat && sosEtat.debut) || Date.now();
    var s = sosSuiviLu();
    if (s && s.debut === debut) {
      if (sosSmsParti && !s.sms) { s.sms = true; sosSuiviNoter(s); }
      return;
    }
    sosSuiviNoter({ debut: debut, liste: liste, sms: sosSmsParti, dit: '' });
    sosSignaler(debut, '', null);
  }

  // Le message de fin, une seule fois par SOS. qui : le proche concerné (il ne reçoit pas le SMS, il sait).
  // true si c'est cet événement qui a clos le SOS.
  function sosDireFin(genre, qui) {
    var s = sosSuiviLu();
    if (!s || s.dit) return false;
    s.dit = genre; // noté avant l'envoi : jamais deux messages, même si la page est relancée pendant l'envoi
    sosSuiviNoter(s);
    var nom = familyName || 'votre proche';
    var prenom = (qui && qui.name) || 'Un proche';
    var texte = genre === 'repondu' ? 'Papote : ' + prenom + ' a répondu au SOS ' + deOuD(nom) + nom + '.'
      : genre === 'pris' ? 'Papote : ' + prenom + ' s’occupe du SOS ' + deOuD(nom) + nom + '.'
        : 'Papote : ' + nom + ' a arrêté son SOS depuis sa tablette. Appelez quand même.';
    var tels = [];
    for (var i = 0; i < (s.liste || []).length; i++) {
      var p = s.liste[i];
      if (p && p.tel && !(qui && qui.uid && p.uid === qui.uid) && tels.indexOf(p.tel) < 0) tels.push(p.tel);
    }
    var parti = false;
    // Pas de message de fin à des proches qui n'ont pas reçu le SMS d'alerte : ils ne sauraient pas de quoi on parle.
    if (s.sms && tels.length) {
      try { parti = android().sendSms(tels.join(','), texte) === true; } catch (e) { parti = false; }
    }
    noterAppel('SOS : fin dite à la famille (' + genre + (qui && qui.name ? ', ' + qui.name : '') + '), SMS ' + (parti ? 'parti vers ' + tels.length + ' numéro(s)' : 'non envoyé'));
    sosSignaler(s.debut, genre, qui);
    return true;
  }

  // Un appel du SOS est en ligne : s'il le reste 2 min 15, c'est une vraie personne, la famille le sait.
  function sosArmerReponseSure() {
    clearTimeout(sosReponseSure);
    if (!gsm || !gsm.sos || !gsm.enLigne) return;
    var appel = gsm;
    sosReponseSure = setTimeout(function () {
      if (gsm !== appel || !appel.enLigne) return;
      sosDireFin('repondu', { uid: appel.uid, name: appel.name });
    }, Math.max(0, SOS_REPONSE_SURE_MS - (Date.now() - appel.enLigneDepuis)));
  }

  // « Je m'en occupe » touché dans l'app (families/{fid}.sosPris = { uid, nom, le }) : les autres proches
  // sont prévenus et la tablette n'appelle plus personne après l'appel en cours (jamais coupé ici).
  function sosPrisEnCharge(pris) {
    if (!pris || !pris.le) return;
    var s = sosSuiviLu();
    if (!s || s.dit || pris.le < s.debut - SOS_PRIS_AVANCE_MS) return; // rien en cours, déjà clos, ou un SOS d'avant
    var qui = { uid: pris.uid || '', name: pris.nom || '' };
    if (!sosDireFin('pris', qui)) return;
    if (!sosEtat) return;
    if ((gsm && gsm.sos) || (gsmDessous && gsmDessous.sos)) { sosNoter({ pris: qui.name || 'Un proche' }); return; } // la chaîne s'arrête à la fin de cet appel
    if (sosEtat.phase === 'attente-gsm' || sosEtat.phase === 'attente-reseau') { sosFini(); return; }
    if (sosEtat.phase === 'tel') sosNoter({ pris: qui.name || 'Un proche' });
  }

  // État du SMS d'alerte du SOS : « attente », « parti » (pris par le réseau) ou « echec » (18/12).
  function smsSosEtat() {
    try { return (android() && android().smsSosEtat) ? String(android().smsSosEtat()) : 'parti'; } catch (e) { return 'attente'; }
  }
  // Attend l'accusé du réseau (2 min au plus) : « Votre SOS est parti » seulement une fois le SMS parti. Les
  // nouveaux essais (10 s, puis chaque minute) sont faits par la tablette ; s'il part plus tard, l'écran le dira.
  // Un seul SMS parti suffit (Tanguy, 18/12 : « si une personne l'a reçu ») ; les autres sont retentés par la tablette.
  var sosSmsSuivi = null;
  function sosSmsVu() {
    if (smsSosEtat() !== 'parti') return false;
    clearInterval(sosSmsSuivi);
    sosSmsParti = true;
    if (sosEtat) sosNoter({ sms: true });
    var s = sosSuiviLu();
    if (s && !s.sms) { s.sms = true; sosSuiviNoter(s); }
    // Écran du SOS déjà affiché : la phrase arrive sous le titre, sans tout redessiner.
    if (callScreen && /\bsos\b/.test(callScreen.className) && !callScreen.querySelector('.call-sub')) {
      var titre = callScreen.querySelector('.call-title');
      if (titre) titre.insertAdjacentElement('afterend', el2('p', 'call-sub', 'Votre SOS est parti par SMS.'));
    }
    return true;
  }
  function sosSmsSuivre() {
    clearInterval(sosSmsSuivi);
    if (sosSmsVu()) return;
    var fin = Date.now() + 120000;
    sosSmsSuivi = setInterval(function () {
      if (!sosSmsVu() && Date.now() > fin) clearInterval(sosSmsSuivi);
    }, 2000);
  }

  function smsSosRecent() {
    var t = 0;
    try { t = Number(localStorage.getItem(SOS_SMS_CLE)) || 0; } catch (e) { t = 0; }
    var now = Date.now();
    return t > 0 && now >= t && now - t < SOS_SMS_PAUSE_MS;
  }

  // La tablette a une carte SIM (même sans réseau téléphonique pour le moment).
  function simPresente() {
    try { return !!(android() && android().wifiStatus && JSON.parse(android().wifiStatus()).sim); } catch (e) { return false; }
  }

  // Le décompte de 5 s du SOS est à l'écran (rien d'autre ne l'a remplacé).
  function sosDecompteEnCours() {
    return !!(callScreen && /\bsos-countdown\b/.test(callScreen.className) && !callScreen.hasAttribute('hidden'));
  }

  // Un proche appelle (carte SIM ou internet) pendant le décompte (choix de Tanguy, 19/11) : le SOS est
  // annulé comme par « Annuler » (rien gardé pour une reprise, aucun proche appelé ni SMS), puis l'appel
  // du proche s'affiche normalement ; à sa fin, l'accueil.
  // Tanguy, 27/11 : si cet appel n'est pas décroché (elle ne peut pas l'atteindre), le SOS repart tout seul,
  // par un nouveau décompte de 5 s (« Annuler » reste possible). Décroché : le SOS reste annulé.
  var SOS_RELANCE_MS = 3 * 60000; // au-delà, l'appui est trop ancien pour repartir sans elle
  var sosARelancer = 0;
  var sosRelance = null; // relance en attente de la fin de l'appel ; un décroché ou un nouveau décompte l'abandonne
  function sosRelancerApresAppelManque() {
    var depuis = sosARelancer;
    sosARelancer = 0;
    var now = Date.now();
    if (!depuis || now < depuis || now - depuis > SOS_RELANCE_MS) return;
    var essais = 0;
    var moi = sosRelance = {};
    var tenter = function () {
      // L'écran « … a appelé » se ferme d'abord. Un autre appel sonne : on attend sa fin (décroché, il abandonne
      // la relance). Un SOS déjà reparti : on laisse.
      if (sosRelance !== moi) return;
      if (sosEtat) { sosRelance = null; return; }
      if (gsm || etatAppelsInternet() || inCall()) { if (++essais < 90) setTimeout(tenter, 1000); else sosRelance = null; return; }
      sosRelance = null;
      noterAppel('SOS relancé : l’appel qui l’avait annulé n’a pas été décroché');
      showSosCountdown();
    };
    setTimeout(tenter, 4500);
  }
  function sosAnnulerParAppel(name, par) {
    sosARelancer = Date.now();
    noterAppel('SOS annulé pendant le décompte : appel entrant de ' + (name || 'un proche') + ' ' + par);
    closeCallScreen(); // efface aussi le « décompte » gardé (voir closeCallScreen)
    leverPausePourSos(false);
  }

  // Après « Annuler » (banc utilisateurs du 19/11 : Mamie ne savait pas si la famille avait été prévenue) :
  // « C'est annulé. Personne n'a été prévenu. » 3 secondes, puis l'accueil. Un toucher ferme tout de suite.
  // Rien n'est encore parti pendant le décompte (ni SMS ni appel) : la phrase est vraie.
  var sosAnnuleTimer = null;
  function sosAnnuleMontrer() {
    ensureCallScreen();
    callScreen.innerHTML = '';
    callScreen.className = 'call-out sos-annule';
    callScreen.removeAttribute('hidden');
    var zone = el2('div', 'sos-annule-zone', '');
    zone.appendChild(el2('h1', 'call-title', 'C’est annulé'));
    zone.appendChild(el2('p', 'call-sub', 'Personne n’a été prévenu.'));
    callScreen.appendChild(zone);
    var fini = false;
    var fermer = function () {
      if (fini) return;
      fini = true;
      clearTimeout(sosAnnuleTimer);
      sosAnnuleTimer = null;
      // Un autre écran (appel reçu, nouveau SOS) a pu prendre la place : on ne le ferme pas.
      if (callScreen && /\bsos-annule\b/.test(callScreen.className)) closeCallScreen();
      leverPausePourSos(false); // appui par erreur : la pause revient (si l'abonnement est en pause)
    };
    on(zone, 'click', fermer);
    clearTimeout(sosAnnuleTimer);
    sosAnnuleTimer = setTimeout(fermer, 3000);
  }

  function showSosCountdown(reprise) {
    sosARelancer = 0; // un décompte est à l'écran : plus rien à relancer
    sosRelance = null;
    clearTimeout(sosAnnuleTimer);
    sosAnnuleTimer = null;
    // Tablette verrouillée : seulement le SOS de son propre écran (Tanguy, 05/11), jamais celui de dessous.
    if (perdue && !window.papoteSosEnCours) return;
    if (reprise !== true) {
      // Nouvel appui : un SOS d'avant qui attendait le réseau téléphonique laisse la place.
      sosFini();
      sosNoter({ phase: 'decompte', verrou: window.papoteSosEnCours === true });
    }
    leverPausePourSos(true); // même sans pause : une pause arrivée pendant le SOS ne le couvre pas
    ensureCallScreen();
    callScreen.innerHTML = '';
    stopRingback();
    callScreen.className = 'call-out sos-countdown';
    callScreen.removeAttribute('hidden');
    var face = famillePhotos();
    if (!/faces/.test(face.className)) face.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16 11a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm-8 0a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm0 2c-2.3 0-7 1.2-7 3.5V19h14v-2.5C15 14.2 10.3 13 8 13zm8 0c-.3 0-.6 0-1 .1 1.2.8 2 1.9 2 3.4V19h6v-2.5c0-2.3-4.7-3.5-7-3.5z"/></svg>';
    callScreen.appendChild(face);
    callScreen.appendChild(el2('h1', 'call-title', 'On appelle toute la famille…'));
    var sub = el2('p', 'call-sub', '');
    callScreen.appendChild(sub);
    var cancel = el2('button', 'sos-cancel', 'Annuler');
    on(cancel, 'click', function () {
      clearInterval(sosTimer);
      sosFini();
      sosAnnuleMontrer();
    });
    callScreen.appendChild(cancel);
    var left = SOS_DELAY_S;
    var show = function () { sub.textContent = 'L’appel part dans ' + left + (left > 1 ? ' secondes' : ' seconde'); };
    show();
    clearInterval(sosTimer);
    sosTimer = setInterval(function () {
      if (!sosDecompteEnCours()) {
        // Le décompte a quitté l'écran sans passer par Annuler (garde-fou, autre écran) : rien ne reste
        // noté « décompte », sinon une relance de la page rouvrirait un SOS que personne n'a vu partir.
        clearInterval(sosTimer);
        if (sosEtat && sosEtat.phase === 'decompte') sosFini();
        return;
      }
      left--;
      if (left > 0) { show(); return; }
      clearInterval(sosTimer);
      startSos(1);
    }, 1000);
  }

  // SOS repris après une relance : appels.js n'est peut-être pas encore connecté à Firebase ; quelques essais.
  // « Raccrocher » pendant un SOS (Tanguy, 19/11) : l'appel en cours est raccroché et plus aucun proche
  // n'est appelé, ni par la carte SIM ni par internet ; rien n'est gardé pour une reprise. Les proches ont
  // déjà reçu le SMS du SOS : ils peuvent rappeler.
  var sosArreterInternet = null;
  function sosRaccrocher() {
    var appel = gsm;
    if (appel && appel.arrete) return; // double appui : un seul arrêt
    if (sosArreterInternet) { try { sosArreterInternet(); } catch (e) { } sosArreterInternet = null; }
    sosDireFin('arrete', null);
    sosFini();
    noterAppel('SOS : arrêté par « Raccrocher », plus aucun proche appelé');
    if (appel) {
      appel.arrete = true;
      appel.onEnd = function () {
        renderCall('ended', 'Appel terminé', '');
        setTimeout(function () { if (!gsm && /state-ended/.test(callScreen.className)) closeCallScreen(); }, 4000);
      };
      raccrochage = 0;
      gsmHangup();
      return;
    }
    if (outCall && outCall.hangup) { try { outCall.hangup(); } catch (e) { } }
    closeCallScreen();
  }

  function sosRelancer(attempt) {
    if (!sosEtat || !sosEtat.reprise || (sosEtat.relances || 0) >= 8) return false;
    sosNoter({ relances: (sosEtat.relances || 0) + 1 });
    renderCall('starting', 'On réessaie…', '');
    setTimeout(function () { if (sosEtat && sosEtat.phase === 'internet') startSos(attempt); }, 4000);
    return true;
  }

  // discret : nouvel essai pendant l'attente du réseau (sosPasParti), rien ne change à l'écran tant que ça ne sonne pas.
  function startSos(attempt, discret) {
    if (attempt === 1 && gsmReady() && phonePeople().length) { startSosTelephone(); return; }
    // Carte SIM présente mais pas de réseau téléphonique : internet d'abord, la carte SIM dès qu'elle peut.
    var attendreGsm = attempt === 1 ? (phonePeople().length > 0 && simPresente()) : !!(sosEtat && sosEtat.attendreGsm);
    sosNoter({ phase: discret ? 'attente-reseau' : 'internet', essai: attempt, attendreGsm: attendreGsm });
    if (!callApiReady()) {
      if (discret || (!attendreGsm && sosRelancer(attempt))) return;
      sosPasParti();
      return;
    }
    if (!discret) renderCall('starting', attempt === 1 ? 'Appel de toute la famille…' : 'On réessaie…', '');
    var finished = false;
    var connecte = false;
    var parti = false; // l'appel est arrivé au serveur : les téléphones sonnent
    var appel = null;
    var departTimer = null, coupeTimer = null, abandonTimer = null, veille = null;
    function arreter() { clearTimeout(departTimer); clearTimeout(coupeTimer); clearTimeout(abandonTimer); clearInterval(veille); if (sosEssai === essai) sosEssai = null; }
    var essai = sosEssai = { abandonner: abandonner, internet: internetLa() }; // internet : vu au départ de l'essai
    sosArreterInternet = function () { finished = true; arreter(); };
    function finish(title, sub, ms) {
      if (finished) return;
      finished = true;
      arreter();
      renderCall('ended', title, sub);
      // Pas si un nouveau SOS a été lancé entre-temps : on fermerait son décompte.
      setTimeout(function () { if (/state-ended/.test(callScreen.className)) { outCall = null; closeCallScreen(); } }, ms || 4000);
    }
    function abandonner() {
      if (finished) return;
      finished = true;
      arreter();
      try { if (appel && appel.abandon) appel.abandon(); else if (appel && appel.hangup) appel.hangup(); } catch (e) { }
    }
    // L'appel par internet est laissé de côté : la carte SIM prend le relais (ou l'attendra).
    function passerALaCarteSim() {
      if (finished) return;
      abandonner();
      outCall = null;
      if (gsmReady()) { startSosTelephone(); return; }
      if (!parti) { sosPasParti(); return; }
      if (attempt === 1) { startSos(2); return; }
      sosEcranSansReseau();
      sosAttendreGsm();
    }
    departTimer = setTimeout(function () {
      if (connecte || finished) return;
      if (parti) { if (attendreGsm && attempt === 1) passerALaCarteSim(); return; }
      if (attendreGsm && gsmReady()) { passerALaCarteSim(); return; }
      // Rien n'est parti : l'écran le dit. Cet essai garde sa chance (réseau très lent), sans rien montrer.
      if (!discret) { discret = true; outCall = null; sosPasParti(); }
    }, SOS_INTERNET_MS);
    // Tablette sans carte SIM, Android sait déjà qu'internet est coupé (box éteinte) : dit au bout de 4 s, pas de 15. Pas
    // tout de suite : Android se trompe parfois, et l'appel arrivé entre-temps affiche « Ça sonne… ». L'essai continue.
    // Jamais avec une carte SIM : après les deux tours, l'écran de fin arrêterait un essai qui a encore sa chance.
    if (!discret && !essai.internet && !simPresente()) {
      coupeTimer = setTimeout(function () {
        if (finished || parti || connecte || discret || internetLa()) return;
        discret = true;
        outCall = null;
        sosPasParti();
      }, SOS_COUPE_MS);
    }
    abandonTimer = setTimeout(function () { if (!parti) abandonner(); }, SOS_ESSAI_MS);
    if (attendreGsm) {
      // Le réseau téléphonique revient pendant que ça sonne : les appels par la carte SIM partent aussitôt.
      // Pas pendant l'appel d'un proche : il recouvrirait son « Décrocher ».
      veille = setInterval(function () { if (!connecte && !gsm && gsmReady()) passerALaCarteSim(); }, SOS_VEILLE_GSM_MS);
    }
    try {
      appel = window.papoteCallFamily({
        sos: attempt,
        onState: function (state, info) {
          if (finished) return;
          if (liaisonAppel(state)) return;
          info = info || {};
          if (state === 'ringing') {
            if (discret && gsm) { abandonner(); return; } // elle est au téléphone (le 15, un proche) : plus tard
            if (!parti) {
              parti = true;
              sosRetardOublier(); // la famille le sait maintenant
              sosNoter({ phase: 'internet', sonne: true });
              if (discret) {
                // Le réseau est revenu : le SOS part, l'écran d'attente laisse la place à « Ça sonne… ».
                discret = false;
                clearInterval(sosVeilleReseau);
                sosVeilleReseau = null;
                outCall = appel;
                urgenceTextes = null;
                decrocheA = Date.now(); // un doigt qui visait « Fermer » ne touche pas « Raccrocher »
                sosSurVerrou();
                leverPausePourSos(true);
                noterAppel('SOS : le réseau est revenu, l’appel est parti');
              }
            }
            var sonne = function () {
              sosEcranSonne = null;
              renderCall('ringing', attempt === 1 ? 'Ça sonne…' : 'Ça sonne encore…',
                info.names && info.names.length ? 'Chez ' + info.names.join(', ') : 'Chez toute la famille');
            };
            // Un proche rappelle par téléphone : son « Décrocher » reste ; pas décroché, « Ça sonne » revient ensuite.
            if (gsm && !gsm.sortant) sosEcranSonne = sonne; else sonne();
          } else if (state === 'connected') {
            // Quelqu'un a décroché : le SOS est fini (une relance ne refait pas sonner la famille).
            connecte = true;
            arreter();
            sosFini();
            sosDireFin('repondu', { uid: info.uid, name: info.name }); // décroché dans l'app : une vraie personne
            appelAbouti(info.uid, info.name);
            renderCall('connected', 'En ligne avec ' + (info.name || 'la famille'), EN_LIGNE, info.uid || null, info.name, info.face);
          } else if (state === 'ended') {
            sosFini();
            finish('Appel terminé', '');
          } else if (state === 'missed' && attempt === 1) {
            if (attendreGsm) { passerALaCarteSim(); return; }
            finished = true;
            startSos(2);
          } else if (state === 'missed') {
            // La famille a reçu l'alerte du serveur ; sans réseau téléphonique, la carte SIM appellera dès son retour.
            finished = true;
            arreter();
            if (!attendreGsm) sosFini();
            sosEcranUrgence('La famille est prévenue', 'Votre SOS lui a été envoyé.');
            if (attendreGsm) sosAttendreGsm();
          } else if (discret && state === 'busy') {
            abandonner(); // un proche appelle justement : l'attente continue derrière
          } else if (state === 'busy') {
            sosFini();
            finished = true;
            arreter();
            sosEcranUrgence('Occupé', 'Réessayez dans un moment.');
          } else if (state === 'failed') {
            // Pas de réseau (appels.js, info.reseau) : l'appel n'a pas atteint le serveur.
            if (!parti && info.reseau) {
              if (attendreGsm && gsmReady()) { passerALaCarteSim(); return; }
              abandonner();
              outCall = null;
              if (!discret) sosPasParti();
              return;
            }
            if (attendreGsm) { passerALaCarteSim(); return; }
            if (sosRelancer(attempt)) { finished = true; arreter(); outCall = null; return; }
            sosFini();
            finished = true;
            arreter();
            sosEcranUrgence('L’appel n’a pas pu partir', 'Réessayez dans un moment.');
          }
        }
      });
      if (!finished && !discret) outCall = appel;
    } catch (e) {
      if (attendreGsm) { passerALaCarteSim(); return; }
      sosFini();
      finished = true;
      arreter();
      sosEcranUrgence('L’appel n’a pas pu partir', 'Réessayez dans un moment.');
    }
  }

  // ---------- Le SOS n'a pas pu partir (24/12) ----------
  // Ni internet, ni réseau téléphonique (ou pas de carte SIM, ou aucun numéro) : l'écran restait sur « Appel de toute la
  // famille… » ou « On réessaie… » 3 minutes, puis l'accueil revenait sans un mot. Maintenant il le dit au bout de 15 s
  // au plus, et la tablette réessaie toute seule jusqu'à 10 minutes après l'appui : la carte SIM ou internet, le premier
  // qui revient. L'écran reste pendant ce temps (« Fermer » le ferme, les essais continuent) ; il change dès que ça sonne.
  // Toujours rien au bout des 10 minutes : il le dit aussi, et se ferme comme tout écran de fin du SOS.
  var SOS_COUPE_MS = 4000;     // Android dit déjà qu'internet est coupé
  var SOS_ESSAI_MS = 45000;    // un essai qui ne répond pas est abandonné, un neuf le remplace
  var SOS_REESSAI_MS = 15000;  // entre deux essais ; tout de suite quand Android dit qu'internet revient
  var sosEcranSonne = null;    // « Ça sonne » retenu pendant l'appel reçu d'un proche
  var sosEssai = null;         // essai par internet en cours, { abandonner }
  // Tablette verrouillée : l'écran du SOS repasse par-dessus le verrou (« Fermer » l'avait remis).
  function sosSurVerrou() {
    if (!sosEtat || !sosEtat.verrou) return;
    window.papoteSosEnCours = true;
    afficherVerrou();
  }
  function sosLacherEssai() { if (sosEssai) sosEssai.abandonner(); }
  function internetLa() {
    try { return !!JSON.parse(android().wifiStatus()).internet; } catch (e) { return false; }
  }
  function sosBoxPanne() {
    return (internetLa() ? 'L’appel ne passe pas.' : 'Internet est coupé.') + ' La tablette réessaie toute seule.';
  }
  function sosPasParti() {
    if (!sosEtat) return;
    // Les appels et le SMS par la carte SIM sont passés avant : la famille a le SMS, le SOS est bien arrivé.
    if (sosEtat.telFait && (sosEtat.sms || sosSmsVu())) {
      sosRetardOublier(); // noté quand le SMS n'était pas encore parti
      sosFini();
      sosEcranUrgence('Votre SOS est parti', 'Un SMS a été envoyé à votre famille.');
      return;
    }
    var deja = sosASonne(sosEtat); // les téléphones ont sonné avant la coupure
    sosNoter({ phase: 'attente-reseau' });
    if (!deja) sosRetardNoter(sosEtat.debut);
    noterAppel('SOS : pas parti, ni internet ni téléphone ; la tablette réessaie');
    sosEcranUrgence(deja ? 'Personne n’a encore répondu' : 'SOS pas encore parti', 'Pas de réseau. La tablette réessaie.', true,
      { titre: deja ? '' : 'Votre SOS n’est pas parti', panne: sosBoxPanne() });
    sosAttendreReseau();
  }

  // ---------- SOS jamais parti : la famille l'apprend au retour d'internet (Tanguy, 31/12) ----------
  // Au bout de 10 minutes sans réseau la tablette arrête d'essayer, et la famille ne savait jamais que Mamie avait appuyé.
  // L'appui est noté dès que l'écran dit « pas parti » (il survit à une tablette éteinte), et oublié si le SOS part
  // finalement. Sinon, une fois le SOS fini et internet revenu, Android l'écrit sur la fiche de la tablette
  // (members/{uid}.sosRetard, gardé et réessayé s'il ne passe pas) et le serveur prévient la famille
  // (functions/sos-retard.js : « Mamie a appuyé sur SOS à 14 h 10, internet était coupé »).
  //   papote.sosRetard { debut, sur } : heure du dernier appui resté sans suite (un vieux SOS ne cache pas le nouveau) ;
  //   sur : l'horloge était juste.
  var SOS_RETARD_CLE = 'papote.sosRetard';
  var SOS_RETARD_TOUR_MS = 5000;
  var sosRetardTours = 0;
  var SOS_RETARD_SMS_MS = 11 * 60000; // un SOS dure 10 minutes au plus : son SMS est confié pendant ce temps
  function sosRetardLu() {
    try { var r = JSON.parse(localStorage.getItem(SOS_RETARD_CLE) || 'null'); return r && r.debut > 0 ? r : null; } catch (e) { return null; }
  }
  function sosRetardNoter(debut) {
    var deja = sosRetardLu();
    if (deja && deja.debut === debut) return; // le même SOS, repris après une relance
    sosRetardTours = 0;
    try { localStorage.setItem(SOS_RETARD_CLE, JSON.stringify({ debut: debut, sur: heureSure() && debut <= Date.now() })); } catch (e) { }
  }
  function sosRetardOublier() {
    sosRetardTours = 0;
    try { localStorage.removeItem(SOS_RETARD_CLE); } catch (e) { }
  }
  // Le SMS de ce SOS est parti après coup (Android le réessaie 30 minutes) : la famille le sait déjà.
  function sosRetardSmsParti(r) {
    var a = 0;
    try { a = +localStorage.getItem(SOS_SMS_CLE) || 0; } catch (e) { }
    return a >= r.debut && a < r.debut + SOS_RETARD_SMS_MS && smsSosEtat() === 'parti';
  }
  function sosRetardDire() {
    // Le SOS peut encore partir, ou repartir si l'appel qui sonne n'est pas décroché ; ou elle est en appel.
    if (sosEtat || gsm || etatAppelsInternet() || sosRelance || Date.now() - sosARelancer < SOS_RELANCE_MS) return;
    var r = sosRetardLu();
    if (!r || !internetLa()) return;
    if (sosRetardSmsParti(r)) { sosRetardOublier(); return; }
    // Horloge pas encore remise à l'heure : le signalement serait daté de travers, l'appli le croirait vieux. 10 min au plus.
    if (!heureSure() && ++sosRetardTours * SOS_RETARD_TOUR_MS < 10 * 60000) return;
    var pris = false;
    try { pris = !!(android() && android().sosRetard) && android().sosRetard(JSON.stringify(r)) === true; } catch (e) { pris = false; }
    if (!pris) return;
    sosRetardOublier();
    noterAppel('SOS : internet est revenu, la famille va savoir que le SOS n’était pas parti');
  }
  setInterval(sosRetardDire, SOS_RETARD_TOUR_MS);

  function sosAttendreReseau() {
    // Essai parti pendant la coupure, box déjà revenue : c'est un retour, un essai neuf part tout de suite.
    var dernier = Date.now(), internet = sosEssai ? sosEssai.internet : internetLa();
    clearInterval(sosVeilleReseau);
    sosVeilleReseau = setInterval(function () {
      var enAppel = gsm || (etatAppelsInternet() && !sosEssai);
      if (!sosEtat || !sosValable(sosEtat)) {
        if (enAppel) return;
        var deja = sosASonne(sosEtat);
        sosSurVerrou();
        sosFini();
        noterAppel('SOS : toujours pas de réseau 10 min après, la tablette arrête d’essayer');
        sosEcranUrgence(deja ? 'Personne n’a pu répondre' : 'SOS pas parti', deja ? 'Réessayez dans un moment.' : 'Pas de réseau. Réessayez plus tard.', false,
          { titre: deja ? '' : 'Votre SOS n’est pas parti', panne: (internetLa() ? 'L’appel ne passe pas.' : 'Internet est toujours coupé.') + ' La tablette a arrêté d’essayer.' });
        return;
      }
      if (enAppel) { sosLacherEssai(); return; } // le 15, ou un proche qui appelle : on attend la fin
      if (sosEtat.telFait && (sosEtat.sms || sosSmsVu())) { sosPasParti(); return; }
      if (!sosEtat.telFait && gsmReady() && phonePeople().length) {
        sosLacherEssai();
        clearInterval(sosVeilleReseau);
        sosVeilleReseau = null;
        sosSurVerrou();
        leverPausePourSos(true);
        startSosTelephone();
        return;
      }
      var la = internetLa(), revient = la && !internet;
      internet = la;
      var panne = callScreen && callScreen.querySelector('.sos-box-panne');
      if (panne && panne.textContent !== sosBoxPanne()) panne.textContent = sosBoxPanne();
      if (revient) sosLacherEssai(); // un essai lancé dans la coupure peut rester muet : un neuf part aussitôt
      if (sosEssai) { dernier = Date.now(); return; }
      if (!revient && Date.now() - dernier < SOS_REESSAI_MS) return;
      dernier = Date.now();
      startSos(sosEtat.sonne || sosEtat.telFait ? 2 : 1, true);
    }, SOS_VEILLE_GSM_MS);
  }

  // Ni carte SIM ni internet n'ont abouti alors que les téléphones ont sonné : le SOS attend le réseau téléphonique
  // derrière cet écran (sosAttendreGsm).
  function sosEcranSansReseau() {
    sosEcranUrgence('Pas de réseau pour le moment', 'La tablette réessaie toute seule.');
  }

  // Pas de réseau téléphonique, internet n'a rien donné : dès que le réseau téléphonique revient
  // (gsmReady), le SMS et les appels par la carte SIM partent, 10 minutes au plus après l'appui.
  function sosAttendreGsm() {
    sosNoter({ phase: 'attente-gsm' });
    clearInterval(sosVeilleGsm);
    sosVeilleGsm = setInterval(function () {
      if (!sosEtat || !sosValable(sosEtat)) { sosFini(); return; }
      // Mamie déjà en communication (un proche a rappelé) : on attend la fin.
      if (gsm || etatAppelsInternet() || !gsmReady()) return;
      clearInterval(sosVeilleGsm);
      sosVeilleGsm = null;
      sosSurVerrou();
      leverPausePourSos(true);
      startSosTelephone();
    }, SOS_VEILLE_GSM_MS);
  }

  // SOS par la carte SIM : un SMS aux 5 premiers proches de l'ordre du SOS, puis un vrai appel au premier (le
  // responsable par défaut), puis aux autres un à un (18 s sans réponse chacun) jusqu'à ce que quelqu'un décroche.
  // Personne : l'appel par internet d'avant (2e essai), qui fait prévenir la famille par le serveur.
  // Tanguy, 22/12 : le SMS ET les appels vont aux 5 premiers de l'ordre du SOS seulement, jamais à toute la
  // famille (« on va pas prévenir toute la famille » ; avant, le SMS partait à tous les numéros). Le message de
  // fin (« a répondu », « s'en occupe », « a arrêté ») va aux mêmes. Moins de 5 proches avec un numéro : ceux-là.
  var SOS_APPELS_MAX = 5;
  // Deux tours de la liste (Tanguy, 11/12), 5 s entre les deux, avant l'appel par internet.
  var SOS_TOURS = 2, SOS_ENTRE_TOURS_MS = 5000;
  var sosEntreTours = null;
  function startSosTelephone() {
    // L'écran « Appeler le 15 » était là : un doigt qui le visait ne touche pas le « Raccrocher » qui arrive.
    if (callScreen && /\bsos-urgence\b/.test(callScreen.className)) decrocheA = Date.now();
    clearTimeout(sosEntreTours);
    sosEntreTours = null;
    clearInterval(sosVeilleReseau); // sinon elle relançait la chaîne entre les deux tours
    sosVeilleReseau = null;
    var gens = phonePeople();
    if (!gens.length && sosEtat && (sosEtat.tous || sosEtat.liste)) gens = sosEtat.tous || sosEtat.liste;
    var liste = [];
    for (var i = 0; i < gens.length; i++) liste.push({ uid: gens[i].uid, name: gens[i].name, tel: gens[i].tel });
    // Les 5 premiers de l'ordre : eux seuls reçoivent le SMS, les appels et le message de fin.
    var appeles = liste.slice(0, SOS_APPELS_MAX);
    var tels = [];
    for (var k = 0; k < appeles.length; k++) if (appeles[k].tel && tels.indexOf(appeles[k].tel) < 0) tels.push(appeles[k].tel);
    // Ne jamais dire « votre SOS est parti » si le SMS n'est pas parti (audit Fable, 5/11).
    // Un SMS de SOS déjà parti il y a moins de 10 min (appuis répétés) : pas de deuxième, la famille l'a.
    // 18/12 : « parti » seulement quand le réseau l'a pris (accusé d'envoi d'Android, SmsEnvoi.java), pas quand il
    // est confié au téléphone. Pas parti : les appels partent quand même, la tablette refait l'envoi toute seule.
    if (smsSosRecent()) {
      sosSmsParti = smsSosEtat() === 'parti';
      if (!sosSmsParti) sosSmsSuivre();
    } else {
      sosSmsParti = false;
      var confie = false;
      var texteSos = 'SOS Papote : ' + (familyName || 'votre proche') + ' a appuyé sur le bouton SOS de sa tablette. Appelez vite.';
      try {
        confie = (android().sendSmsSos ? android().sendSmsSos(tels.join(','), texteSos) : android().sendSms(tels.join(','), texteSos)) === true;
      } catch (e) { confie = false; }
      if (confie) {
        try { localStorage.setItem(SOS_SMS_CLE, String(Date.now())); } catch (e) { }
        sosSmsSuivre();
      }
    }
    sosNoter({ phase: 'tel', liste: appeles, tous: liste, index: -1, sms: sosSmsParti, attendreGsm: false, enLigneDepuis: 0, tour: 1 });
    sosSuiviDemarrer(appeles); // le message de fin va à ceux qui ont reçu le SMS : les mêmes 5
    if (liste.length > appeles.length) noterAppel('SOS : SMS et appels aux ' + appeles.length + ' premiers proches sur ' + liste.length);
    sosRetardOublier(); // la famille le sait maintenant : SMS et appels
    renderSos('starting', 'SOS : on prévient la famille…', null, null);
    sosChaine(appeles, 0)(false);
  }

  // Cet appel du SOS a-t-il eu une chance de sonner chez le proche ? Ligne bloquée par l'opérateur, occupé, téléphone éteint :
  // non (31/12, carte dont les appels étaient bloqués : l'écran disait « Personne n'a encore répondu », comme si les
  // téléphones avaient sonné). Android ne distingue pas un refus du proche d'un blocage : dans le doute, non.
  var SOS_SONNE_MS = 10000;
  function sosAppelPasse(g, etat) {
    if (g.enLigne || g.sansReponse) return true;
    if (g.messagerie || etat.cause === 'occupe' || etat.cause === 'erreur') return false;
    return !!g.depart && Date.now() - g.depart >= SOS_SONNE_MS;
  }
  // Des téléphones ont-ils sonné pour ce SOS, par internet ou par la carte SIM ?
  function sosASonne(e) { return !!e && !!(e.sonne || (e.telFait && e.joint)); }

  // Un répondeur raccroche seul vers 2 min 07 (mesuré, 13/11) : ce proche n'est pas rappelé au 2e tour, le SOS n'y perd
  // pas 2 minutes de plus. Un appel plus court ne dit rien : il est rappelé.
  var SOS_REPONDEUR_MS = 120000;
  function sosNoterMessagerie(g) {
    if (!sosEtat || !g.tel || Date.now() - g.enLigneDepuis < SOS_REPONDEUR_MS) return;
    sosNoter({ repondeurs: (sosEtat.repondeurs || []).concat([g.tel]) });
    noterAppel('SOS : ' + g.who + ', sans doute un répondeur, pas rappelé au 2e tour');
  }

  // La suite de la chaîne à partir du proche n : chaque appel fini (sans vraie réponse) passe au suivant.
  function sosChaine(liste, n) {
    var suivant = function (repondu) {
      if (repondu) {
        sosFini();
        renderCall('ended', 'Appel terminé', '');
        setTimeout(function () { if (!gsm && /state-ended/.test(callScreen.className)) closeCallScreen(); }, 4000);
        return;
      }
      // Un proche a touché « Je m'en occupe » pendant l'appel d'avant : plus personne n'est appelé.
      if (sosEtat && sosEtat.pris) {
        var quiSen = sosEtat.pris;
        sosFini();
        noterAppel('SOS : ' + quiSen + ' s’en occupe, plus aucun proche appelé');
        renderCall('ended', quiSen + ' s’occupe de vous', 'La famille est prévenue.');
        setTimeout(function () { if (!gsm && /state-ended/.test(callScreen.className)) closeCallScreen(); }, 8000);
        return;
      }
      var repondeurs = (sosEtat && (sosEtat.tour || 1) > 1 && sosEtat.repondeurs) || [];
      while (n < liste.length && repondeurs.indexOf(liste[n].tel) >= 0) n++;
      if (n >= liste.length) {
        // Personne au 1er tour (Tanguy, 11/12 : un seul appel quand il ne répondait pas) : 5 s, puis un 2e tour
        // des mêmes proches, dans le même ordre.
        if (sosEtat && (sosEtat.tour || 1) < SOS_TOURS) {
          sosNoter({ phase: 'tel', tour: (sosEtat.tour || 1) + 1, index: -1, enLigneDepuis: 0, depart: 0 });
          noterAppel('SOS : personne n’a décroché, tour ' + sosEtat.tour + ' dans ' + Math.round(SOS_ENTRE_TOURS_MS / 1000) + ' s');
          renderSos('starting', 'SOS : on rappelle la famille…', null, null);
          var etatTour = sosEtat;
          clearTimeout(sosEntreTours);
          sosEntreTours = setTimeout(function () {
            sosEntreTours = null;
            // SOS arrêté (« Raccrocher »), fini ou remplacé, ou un appel en cours entre-temps : plus d'appel.
            if (sosEtat !== etatTour || gsm) return;
            sosChaine(liste, 0)(false);
          }, SOS_ENTRE_TOURS_MS);
          return;
        }
        // Personne n'a décroché : la famille est prévenue par le serveur (appel internet, 2e essai).
        if (sosEtat) sosNoter({ telFait: true });
        if (callApiReady()) { startSos(2); return; }
        if (sosEtat && !sosSmsParti && !sosASonne(sosEtat)) { sosPasParti(); return; } // rien n'est parti : elle réessaie
        sosFini();
        sosEcranUrgence(sosSmsParti ? 'Votre SOS est parti' : 'Personne n’a pu répondre',
          sosSmsParti ? 'Un SMS a été envoyé à votre famille.' : 'Réessayez dans un moment.');
        return;
      }
      sosNoter({ phase: 'tel', index: n, enLigneDepuis: 0, depart: 0 });
      var p = liste[n++];
      startGsmCall(p.uid, p.name, p.tel, suivant);
    };
    return suivant;
  }

  // Page rechargée pendant un appel SIM du SOS : l'appel reste un appel de SOS (écran SOS, puis le
  // proche suivant s'il ne répond pas), jamais un appel ordinaire. true si l'appel a été repris ainsi.
  function reprendreAppelSos(etat) {
    if (gsm || !etat || !etat.sortant || etat.etat === 'fin') return false;
    var e = sosEtat || sosLu();
    if (!sosValable(e) || e.phase !== 'tel') return false;
    sosEtat = e;
    var liste = e.liste || [];
    var idx = typeof e.index === 'number' ? e.index : -1;
    for (var i = 0; i < liste.length; i++) if (etat.numero && memeNumero(etat.numero, liste[i].tel)) { idx = i; break; }
    var p = liste[idx] || { uid: etat.uid || null, name: etat.name || '', tel: etat.numero || '' };
    sosSurVerrou();
    leverPausePourSos(true);
    sosSmsParti = !!e.sms;
    var who = p.name || etat.name || 'votre proche';
    // depart : gardé avec le SOS ; inconnu (0), la règle de la messagerie directe ne s'applique pas à cet appel.
    gsm = { uid: p.uid || etat.uid || null, name: p.name || etat.name || '', tel: p.tel || etat.numero || '', sortant: true, enLigne: false, timer: null, onEnd: sosChaine(liste, idx + 1), who: who, sos: true, depart: e.depart || 0 };
    if (etat.etat === 'enLigne') {
      gsm.enLigne = true;
      gsm.enLigneDepuis = e.enLigneDepuis || Date.now();
      if (!e.enLigneDepuis) sosNoter({ enLigneDepuis: gsm.enLigneDepuis });
      sosArmerReponseSure();
    } else {
      renderSos('starting', 'SOS : on appelle ' + who + '…', gsm.uid, gsm.name);
      var connu = gsm.depart;
      if (!connu) gsm.depart = Date.now(); // départ inconnu : le délai sans réponse repart d'ici
      armerSansReponse();
      gsm.depart = connu;
    }
    sosNoter({ index: idx });
    onGsm(etat);
    return true;
  }

  // Au démarrage de la page : un SOS gardé (moins de 5 min) reprend là où il en était. true s'il a repris.
  function reprendreSos() {
    if (sosEtat || gsm) return false; // déjà en route dans cette page
    var e = sosLu();
    if (!e) return false;
    if (!sosValable(e)) {
      // Tablette éteinte avant que l'écran ait pu dire « pas parti » : personne ne l'a su.
      // Pendant les appels par la carte SIM aussi (ligne bloquée) : aucun n'a sonné, aucun SMS n'est parti.
      if ((e.phase === 'internet' || e.phase === 'tel') && !e.sonne && !e.joint && !e.sms && e.debut) sosRetardNoter(e.debut);
      sosFini();
      return false;
    }
    var appel = null;
    try { appel = JSON.parse((android() && android().phoneState) ? (android().phoneState() || '{}') : '{}'); } catch (x) { appel = null; }
    var enCours = appel && appel.etat && appel.etat !== 'fin';
    if (enCours && appel.sortant && e.phase === 'tel') return reprendreAppelSos(appel);
    if (enCours && appel.urgence) return false; // Mamie est au 15 : le SOS gardé n'est pas effacé
    if (enCours) {
      // Un proche rappelle (ou un appel sans rapport) : il est repris tel quel, le SOS a eu sa réponse.
      sosFini();
      return false;
    }
    sosEtat = e;
    sosNoter({ reprise: true, relances: 0 });
    if (e.phase !== 'attente-gsm') sosSurVerrou(); // attente sans écran : le verrou reste jusqu'aux appels
    sosSmsParti = !!e.sms;
    noteGardeFou('SOS repris après un redémarrage de la page (' + e.phase + ')', false);
    if (e.phase === 'decompte') { showSosCountdown(true); return true; }
    leverPausePourSos(true);
    if (e.phase === 'tel') {
      // L'appel du proche en cours s'est terminé pendant la relance : on passe au suivant.
      ensureCallScreen();
      renderSos('starting', 'SOS : on prévient la famille…', null, null);
      sosChaine(e.liste || [], (typeof e.index === 'number' ? e.index : -1) + 1)(false);
    } else if (e.phase === 'internet') {
      ensureCallScreen();
      startSos(e.essai === 2 ? 2 : 1);
    } else if (e.phase === 'attente-gsm') {
      sosAttendreGsm();
    } else if (e.phase === 'attente-reseau') {
      sosPasParti();
    } else {
      sosFini();
      return false;
    }
    return true;
  }

  // ---------- Options réglées par la famille : Écouter, Jeux ----------
  // families/{fid}.options = { lecture, sos, quinze, meteo, rappelsAccueil, dureeAffichage, jeux, raccrocher, refuser, accueil, diaporama } ; la radio a été retirée le 07/12 (lu par Sync.java).

  var options = {};

  function setOptions(o) {
    options = o || {};
    // « Raccrocher » enlevé depuis l'admin (Tanguy, 13/12) : Mamie touche l'écran n'importe comment et coupe ses
    // appels. options.raccrocher === false (Sync.java, depuis families/{fid}.sansRaccrocher) : plus aucun bouton « Raccrocher » (appel reçu, appel lancé, SOS). La
    // famille raccroche, et les fins automatiques restent (sans réponse, liaison perdue, 3 min sans image).
    // « Décrocher » et « Annuler » du SOS ne sont jamais enlevés. Les boutons restent dans la page, seulement
    // cachés : appels.js lit leur état pour savoir où en est l'appel.
    document.documentElement.classList.toggle('sans-raccrocher', options.raccrocher === false);
    showListenButtons();
    setupJeux();
    showSosButton();
    // Météo et prochain rappel de l'accueil : affichés sauf si la famille les a enlevés.
    if (weatherReady) show($('weather'), options.meteo !== false);
    checkReminders();
    majAccueil();
    // Vitesse des photos changée par la famille : l'accueil et le diaporama prennent le nouveau rythme tout de suite.
    // (onPosts redonne les options à chaque envoi : rien n'est relancé tant que la vitesse ne change pas.)
    if (cadreTimer && cadreRythme !== frameMs()) {
      planifierCadre();
      if (isShown('view-photos')) restartSlides();
    }
  }

  // « Écouter » : la tablette lit le message ou le rappel à voix haute.
  function listenButton(id, getText, container) {
    var b = $(id);
    if (!b) {
      b = document.createElement('button');
      b.id = id;
      b.className = 'ln-btn listen';
      b.setAttribute('aria-label', 'Écouter');
      b.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 10v4h4l5 5V5L7 10H3zm13.5 2A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg><span>Écouter</span>';
      on(b, 'click', function () {
        // Un doigt qui hésite touche deux fois de suite : le 2e toucher (moins de 600 ms après)
        // ne doit ni arrêter ni relancer la lecture (double clic, 30/10).
        if (Date.now() - (b.dernierToucher || 0) < 600) return;
        b.dernierToucher = Date.now();
        if (speech !== 'idle') { stopSpeaking(); return; }
        sayAloud(getText());
      });
      container.insertBefore(b, container.firstChild);
    }
    return b;
  }

  // « Écouter » montre ce qui se passe : « Un instant… » pendant que la voix se prépare, puis
  // « Arrêter » qui pulse pendant la lecture (Android prévient : onSpeech), et retour à « Écouter ».
  var speech = 'idle';   // idle | loading | speaking
  var speechTimer = null;
  function setSpeech(state) {
    speech = state;
    clearTimeout(speechTimer);
    // Sans nouvelles d'Android (moteur de voix bloqué), le bouton ne reste pas coincé.
    if (state !== 'idle') speechTimer = setTimeout(function () { setSpeech('idle'); }, state === 'loading' ? 10000 : 120000);
    var label = state === 'loading' ? 'Un instant…' : state === 'speaking' ? 'Arrêter' : 'Écouter';
    var list = document.querySelectorAll('.ln-btn.listen');
    for (var i = 0; i < list.length; i++) {
      list[i].className = 'ln-btn listen' + (state === 'idle' ? '' : ' ' + state);
      list[i].querySelector('span').textContent = label;
    }
  }
  // Phrase fixe (mot par défaut d'une photo) : jouée depuis son fichier MP3, voix Google « Kore »
  // enregistrée une fois (outils/voix/generer-voix-google.js). Tout le reste : la voix d'Android.
  // Voix Google d'un message ou d'un rappel (functions/voix.js), retrouvée par le texte affiché.
  var voixDuTexte = {};
  var annonceDuTexte = {}; // « Julie vous écrit : », jouée juste avant (fichier à part, gardé)
  // Le carillon d'arrivée (Android) est-il en train de sonner ? On attend qu'il finisse, 8 s au plus.
  function apresCarillon(fn, depuis) {
    depuis = depuis || Date.now();
    var a = android();
    var sonne = false;
    try { sonne = !!(a && a.carillonEnCours && a.carillonEnCours()); } catch (e) { }
    if (sonne && Date.now() - depuis < 8000) { setTimeout(function () { apresCarillon(fn, depuis); }, 250); return; }
    fn();
  }

  // Envoi de moins de 2 minutes sans sa voix : on l'attend jusqu'à 10 s (elle arrive avec onPosts).
  function attendreVoix(p, fn, depuis) {
    depuis = depuis || Date.now();
    var t = overlayText(p);
    var recent = p.createdAt && Date.now() - p.createdAt < 120000;
    if (!voixDuTexte[t] && recent && Date.now() - depuis < 10000) {
      setTimeout(function () { attendreVoix(p, fn, depuis); }, 400);
      return;
    }
    fn();
  }

  function noteVoix(text, url, annonce) {
    if (text && url) voixDuTexte[text] = url;
    if (text && annonce) annonceDuTexte[text] = annonce;
  }
  var motAudio = null;
  // Voix enregistrée (Google) plus forte : elle sortait bien plus bas que la sonnerie (Tanguy, 28/10).
  // Gain ×4 dans la page, avec un limiteur pour ne jamais saturer.
  var voixCtx = null;
  var VOIX_GAIN = 4;
  function voixForte(url) {
    return renforcer(new Audio(url), url, VOIX_GAIN);
  }
  // Vidéos du diaporama ×2 (Tanguy, 29/10 : « mieux vaut que 100 % soit trop fort »), même limiteur.
  var VIDEO_GAIN = 2;
  function renforcer(a, url, facteur) {
    // Seulement pour les sons de la tablette (même adresse) : un son en ligne sans autorisation
    // CORS deviendrait muet une fois branché sur Web Audio. Un élément n'est branché qu'une fois.
    var local = !/^https?:/.test(url) || url.indexOf(location.origin + '/') === 0;
    if (!local || a.papoteRenfort) return a;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return a;
      if (!voixCtx) voixCtx = new AC();
      if (voixCtx.resume) voixCtx.resume();
      var src = voixCtx.createMediaElementSource(a);
      var gain = voixCtx.createGain();
      gain.gain.value = facteur;
      var lim = voixCtx.createDynamicsCompressor();
      lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.1;
      src.connect(gain); gain.connect(lim); lim.connect(voixCtx.destination);
      a.papoteRenfort = true;
      // Une voix (lecteur créé pour une seule lecture) : ses branchements sont défaits à la fin, sinon
      // ils s'empilent en mémoire jusqu'au rechargement du dimanche. Pas les vidéos : leur lecteur ressert.
      if (!a.tagName || a.tagName === 'AUDIO') {
        var debrancher = function () {
          a.removeEventListener('ended', debrancher);
          a.removeEventListener('error', debrancher);
          a.removeEventListener('pause', debrancher);
          try { src.disconnect(); gain.disconnect(); lim.disconnect(); } catch (e) { }
        };
        a.addEventListener('ended', debrancher);
        a.addEventListener('error', debrancher);
        a.addEventListener('pause', debrancher); // coupée par une autre voix : jamais reprise
      }
    } catch (e) { /* sans Web Audio : volume normal */ }
    return a;
  }

  function sayAloud(text) {
    if (!text) return;
    // Photo sans mot : « Julie vous écrit : Gros bisous ! ». Le mot a sa voix enregistrée (dans la voix
    // du proche si le serveur l'a faite, sinon celle de la tablette), l'annonce vient du serveur.
    var sep = text.indexOf(' vous écrit : ');
    var i = MOTS.indexOf(sep >= 0 ? text.slice(sep + 14) : text);
    var url = voixDuTexte[text] || (i >= 0 ? 'voix/mots/mot-' + i + '.mp3' : null);
    if (url) {
      if (motAudio) motAudio.pause();
      var annonce = annonceDuTexte[text] || null;
      motAudio = voixForte(annonce || url);
      if (annonce) {
        var suite = motAudio;
        suite.onended = function () {
          if (motAudio !== suite) return;
          motAudio = voixForte(url);
          motAudio.onended = function () { setSpeech('idle'); };
          motAudio.onerror = function () { setSpeech('idle'); };
          motAudio.play();
        };
      }
      var dejaLu = false;
      var parAndroid = function () { // son injoignable (hors ligne) : la voix d'Android lit le texte
        if (dejaLu) return; // onerror ET play().catch arrivent tous les deux : une seule lecture
        dejaLu = true;
        setSpeech('idle');
        if (android() && android().speak) { setSpeech('loading'); android().speak(text); }
      };
      if (!annonce) motAudio.onended = function () { setSpeech('idle'); };
      motAudio.onerror = parAndroid;
      setSpeech('speaking');
      var pr = motAudio.play();
      if (pr && pr.catch) pr.catch(parAndroid);
      return;
    }
    if (!android() || !android().speak) return;
    setSpeech('loading');
    android().speak(text);
  }
  function onSpeech(data) {
    var st = data && data.state;
    if (st === 'speaking') setSpeech('speaking');
    else if (st === 'done') setSpeech('idle');
  }

  function showListenButtons() {
    var o = listenButton('overlay-listen', function () { return overlayText(overlayPost); }, $('overlay-actions'));
    var mode = overlayPost ? (overlayPost.image ? 'photo' : overlayPost.type || 'message') : '';
    show(o, !!options.lecture && !!overlayText(overlayPost) && (mode === 'message' || mode === 'text' || mode === 'photo'));
    var r = listenButton('reminder-listen', function () {
      return alerting ? alerting.r.title : '';
    }, $('reminder-done').parentNode);
    show(r, !!options.lecture);
  }

  function overlayText(p) {
    if (!p) return '';
    // Photo sans légende : annoncée comme les autres, puis le mot par défaut affiché (voix enregistrée).
    var t = p.image ? (legende(p.text) || motParDefaut(p)) : p.text;
    if (!t) return '';
    return (p.authorName ? p.authorName + ' vous écrit : ' : '') + t;
  }

  // Lecture à voix haute toute seule, une seule fois par message ou rappel, quand la caméra voit
  // Mamie devant l'écran (si la famille n'a pas enlevé la lecture). Le bouton « Écouter » reste.
  var spoken = {};
  function speakOnce(id, text) {
    console.warn('Lecture auto : visage vu (' + (options.lecture ? 'lecture activée' : 'lecture désactivée') + (text ? '' : ', rien à lire') + ')');
    if (!options.lecture || !text || spoken[id]) return;
    spoken[id] = true;
    sayAloud(text);
  }

  function stopSpeaking() {
    if (motAudio) { motAudio.pause(); motAudio = null; }
    if (android() && android().stopSpeaking) android().stopSpeaking();
    setSpeech('idle');
  }

  // La rangée de l'accueil qui porte « Appeler » et « Jeux » (créée au premier besoin).
  function rangeeAccueil() {
    var row = document.querySelector('#view-home .home-actions');
    if (row) return row;
    var call = document.querySelector('#view-home .call-btn');
    if (!call) return null;
    row = document.createElement('div');
    row.className = 'home-actions';
    call.parentNode.insertBefore(row, call);
    row.appendChild(call);
    return row;
  }

  // « Loisirs » (23/12, Tanguy ; « Jeux » du 07/12) : allumé par la famille (options.jeux = { paires, mots }), éteint sans réglage.
  // Ouvre le menu Loisirs (24/12) : les jeux, la météo de la semaine et le quiz (loisirs.js).
  // Tout est dans la page (jeux.js) : rien n'est téléchargé, le forfait SIM n'est pas touché.
  // Appels, envois, rappels et SOS s'affichent par-dessus comme sur l'accueil ; la nuit, la veille ramène à
  // l'accueil ; la partie en cours est gardée et « Jeux » la rouvre.
  var jeuxBtn = null;
  var jeuxPret = false;

  // Empreinte d'une photo (8x8 gris, chaque case plus claire ou plus sombre que la moyenne) : deux envois de la même
  // photo, même recompressée, ont la même. Calculée une photo à la fois, seulement si les jeux sont allumés.
  var empreintes = {};
  var empreinteEnCours = false;
  function empreintePhotos() {
    if (empreinteEnCours || !options.jeux) return;
    var u = null;
    for (var i = 0; i < photos.length && i < 60 && !u; i++) {
      var x = photos[i] && photos[i].image;
      if (x && empreintes[x] === undefined) u = x;
    }
    if (!u) return;
    empreinteEnCours = true;
    var img = new Image();
    var fin = function (e) {
      empreintes[u] = e || '';
      empreinteEnCours = false;
      setTimeout(empreintePhotos, 200);
    };
    img.onload = function () {
      try {
        var c = document.createElement('canvas');
        c.width = 8; c.height = 8;
        var g = c.getContext('2d');
        g.drawImage(img, 0, 0, 8, 8);
        var d = g.getImageData(0, 0, 8, 8).data, gris = [], somme = 0;
        for (var k = 0; k < 64; k++) { var v = d[k * 4] * 0.3 + d[k * 4 + 1] * 0.59 + d[k * 4 + 2] * 0.11; gris.push(v); somme += v; }
        var moy = somme / 64, bits = '';
        for (k = 0; k < 64; k++) bits += gris[k] > moy ? '1' : '0';
        fin(img.naturalWidth > img.naturalHeight ? 'l' + bits : 'h' + bits);
      } catch (e) { fin(''); }
    };
    img.onerror = function () { fin(''); };
    img.src = u;
  }
  // Deux empreintes de photos sans rapport ont une trentaine de cases différentes sur 64. Le même jour, plus sévère.
  function seRessemblent(a, b) {
    if (a.image === b.image) return true;
    var x = empreintes[a.image], y = empreintes[b.image];
    var memeJour = !!a.createdAt && !!b.createdAt && new Date(a.createdAt).toDateString() === new Date(b.createdAt).toDateString();
    if (!x || !y) return memeJour; // empreinte pas encore connue
    var ecart = 0;
    for (var i = 1; i < x.length; i++) if (x.charAt(i) !== y.charAt(i)) ecart++; // le 1er signe : couchée ou debout
    return ecart <= (memeJour ? 20 : 12);
  }
  var MOIS_JEUX = 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(' ');
  function setupJeux() {
    var J = window.PapoteJeux;
    if (!J) return;
    if (!jeuxPret) {
      jeuxPret = true;
      J.init($('view-jeux'), {
        accueil: function () { showView('view-home'); },
        // Un appel, un rappel, une photo ou une fenêtre devant le jeu : la partie attend.
        couvert: function () {
          return ecranAppelOuvert() || isShown('overlay') || isShown('reminder-alert') || fenetreDessus();
        },
        // La météo déjà reçue pour l'accueil (rien de plus n'est téléchargé), avec les dessins de l'accueil.
        meteo: function () {
          return {
            permise: options.meteo !== false, data: meteoRecue,
            // Sa ville, choisie ou changée par elle (Tanguy, 29/12) : la recherche se fait côté Android, la page ne s'arrête pas.
            ville: maVille(),
            chercher: android() && android().meteoChercher ? function (code, recu) {
              villesAttendues = { n: ++nRecherche, recu: recu };
              android().meteoChercher(code, nRecherche);
            } : null,
            choisir: function (v) {
              // Une autre ville : plus une seule seconde le temps de l'ancienne.
              if (v.nom !== maVille()) { meteoRecue = null; weatherReady = false; show($('weather'), false); }
              android().meteoChoose(v.nom, v.lat, v.lon);
              villeLue = null;
            },
            dessin: function (code, jour) { return weatherSvg((WEATHER[code] || ['cloudy'])[0], jour); }
          };
        },
        // Les photos déjà dans la tablette, sans doublon, les plus récentes d'abord.
        // Une même photo envoyée deux fois (ou deux photos presque pareilles) n'y est qu'une fois : sinon deux cartes
        // identiques ne faisaient pas une paire (journée de Mamie rejouée, 10/12). L'empreinte de chaque photo est
        // calculée en fond (empreintePhotos) ; pas encore connue, la photo compte par son adresse.
        photoLa: function (u) {
          for (var i = 0; i < photos.length; i++) if (photos[i] && photos[i].image === u && photos[i].garder !== false) return true;
          return false;
        },
        // Sous la photo d'un puzzle fini : « Photo de Julie, 12 décembre ».
        legende: function (u) {
          for (var i = 0; i < photos.length; i++) {
            var p = photos[i];
            if (!p || p.image !== u || !p.authorName) continue;
            var d = p.createdAt ? new Date(p.createdAt) : null, an = d && d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : '';
            return 'Photo ' + deOuD(p.authorName) + p.authorName + (d ? ', ' + (d.getDate() === 1 ? '1er' : d.getDate()) + ' ' + MOIS_JEUX[d.getMonth()] + an : '');
          }
          return '';
        },
        photos: function () {
          var out = [], vus = {};
          for (var i = 0; i < photos.length && i < 300; i++) {
            var u = photos[i] && photos[i].image;
            if (!u || photos[i].garder === false) continue; // pas dans son diaporama : jamais dans les jeux
            var cle = empreintes[u] ? 'e:' + empreintes[u] : 'u:' + u;
            if (vus[cle] || vus['u:' + u]) continue;
            vus[cle] = true; vus['u:' + u] = true;
            out.push(u);
          }
          return out;
        },
        // Pour les paires : au hasard, sans deux photos qui se ressemblent (même scène, même jour), sinon le jeu
        // devient pénible (Tanguy, 24/12).
        photosVariees: function () {
          var out = [], tirage = [], j, t;
          for (var i = 0; i < photos.length && i < 60; i++) {
            if (photos[i] && photos[i].image && photos[i].garder !== false) tirage.push(photos[i]);
          }
          for (i = tirage.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = tirage[i]; tirage[i] = tirage[j]; tirage[j] = t; }
          for (i = 0; i < tirage.length; i++) {
            for (j = 0; j < out.length; j++) if (seRessemblent(tirage[i], out[j])) break;
            if (j === out.length) out.push(tirage[i]);
          }
          return out.map(function (p) { return p.image; });
        }
      });
    }
    // Réglage changé pendant une partie : rien ne bouge sous les doigts, il s'applique à la prochaine ouverture.
    J.regler(options.jeux, isShown('view-jeux'));
    if (!jeuxBtn) {
      var row = rangeeAccueil();
      if (!row) return;
      jeuxBtn = document.createElement('button');
      jeuxBtn.className = 'big-btn radio-btn jeux-btn';
      jeuxBtn.setAttribute('aria-label', 'Loisirs');
      jeuxBtn.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M5 3.5h4.5a1.5 1.5 0 0 1 1.5 1.5v4.5A1.5 1.5 0 0 1 9.5 11H5a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 5 3.5zm9.5 0H19A1.5 1.5 0 0 1 20.5 5v4.5A1.5 1.5 0 0 1 19 11h-4.5A1.5 1.5 0 0 1 13 9.5V5a1.5 1.5 0 0 1 1.5-1.5zM5 13h4.5a1.5 1.5 0 0 1 1.5 1.5V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19v-4.5A1.5 1.5 0 0 1 5 13zm9.5 0H19a1.5 1.5 0 0 1 1.5 1.5V19a1.5 1.5 0 0 1-1.5 1.5h-4.5A1.5 1.5 0 0 1 13 19v-4.5a1.5 1.5 0 0 1 1.5-1.5z"/></svg><span>Loisirs</span>';
      on(jeuxBtn, 'click', function () {
        if (!window.PapoteJeux.disponible()) return;
        showView('view-jeux');
        window.PapoteJeux.ouvrir();
      });
      row.appendChild(jeuxBtn);
    }
    var voir = !!options.jeux && J.disponible();
    // Éteints pendant une partie : le bouton s'en ira au retour à l'accueil (prochain réglage reçu).
    if (isShown('view-jeux')) voir = voir || !jeuxBtn.hasAttribute('hidden');
    show(jeuxBtn, voir);
    majRangeeAccueil();
    empreintePhotos();
  }

  // « Appeler » ne rétrécit que si « Jeux » est à côté (Tanguy, 30/11, pour la radio d'alors).
  // La radio a été retirée le 07/12 (Tanguy : accueil trop plein) ; la classe a gardé son nom.
  function majRangeeAccueil() {
    var row = document.querySelector('#view-home .home-actions');
    if (!row) return;
    var j = !!jeuxBtn && !jeuxBtn.hasAttribute('hidden');
    row.classList[j ? 'add' : 'remove']('avec-radio');
  }


  // Un écran d'appel est ouvert, quel qu'il soit : appel, « Qui voulez-vous appeler ? », décompte du SOS, fin d'appel.
  // Un nouvel envoi ou un rappel attend sa fermeture : sinon il s'ouvrait DESSOUS (caché), lu à voix haute par-dessus
  // le décompte, et compté « vu » dès que la caméra voyait Mamie devant la liste (journée de Mamie rejouée, 2e passe).
  function ecranAppelOuvert() {
    return inCall() || (!!callScreen && !callScreen.hasAttribute('hidden'));
  }

  function inCall() {
    var ids = ['call-ring', 'call-view'];
    for (var i = 0; i < ids.length; i++) if ($(ids[i]) && isShown(ids[i])) return true;
    if (gsm) return true; // appel par la carte SIM (sonnerie ou conversation)
    // Appel lancé par Mamie (« Ça sonne… », « En ligne avec… »), pas le choix de la personne.
    return !!callScreen && !callScreen.hasAttribute('hidden') && /state-(starting|ringing|connected)/.test(callScreen.className);
  }

  // Une fenêtre est-elle ouverte par-dessus l'accueil (nouvel envoi, rappel, anniversaire, appel,
  // SOS) ? Android ne joue alors pas le carillon d'un nouvel envoi : il attend son tour dans la
  // file, sans sonner par-dessus (Tanguy, 29/10). L'accueil, « Appeler » et le diaporama sonnent.
  // Redit chaque seconde : Android oublie une fenêtre qu'on ne lui redit plus (page arrêtée).
  function fenetreOuverte() {
    var ids = ['overlay', 'reminder-alert', 'bday-alert', 'redemarrer', 'verif-camera'];
    for (var i = 0; i < ids.length; i++) if ($(ids[i]) && isShown(ids[i])) return true;
    if (inCall() || connexionOuverte()) return true;
    return !!callScreen && !callScreen.hasAttribute('hidden') && !pickerOpen();
  }
  setInterval(function () {
    try { if (android() && android().fenetre) android().fenetre(fenetreOuverte()); } catch (e) { }
    // SOS en cours : Android n'ouvre pas la fenêtre « Redémarrer la tablette ? » (volume bas tenu 10 s).
    // Dit seulement quand ça change (pas d'appel à Android chaque seconde).
    var sa = sosActif();
    if (sa !== sosDit) {
      try { if (android() && android().sosEnCours) { android().sosEnCours(sa); sosDit = sa; } } catch (e) { }
    }
    // Un appel de Mamie, par la carte SIM ou un SOS pendant « Vérifier la caméra » : elle se ferme (appels.js).
    if (verifOuvert() && (ecranAppelOuvert() || sosActif())) { try { window.papoteVerifFermer('interrompue'); } catch (e) { } }
    // Un appel ou un SOS arrive pendant que la fenêtre est ouverte : elle se ferme.
    if (redemarrerEl && !redemarrerEl.hasAttribute('hidden') && !redemarrerLance && (inCall() || sosActif())) fermerRedemarrage('appel ou SOS');
  }, 1000);

  // ---------- Redémarrer la tablette (volume bas tenu 10 s, Tanguy 18/11) ----------
  // Android (MainActivity, Redemarrage.java) appelle Papote.demanderRedemarrage après 10 s d'appui sur
  // volume bas. Oui : la tablette redémarre (jamais d'extinction). Non, ou 1 minute sans réponse (Tanguy, 19/11) : la fenêtre
  // se ferme. Jamais pendant un appel ni un SOS. Si la page ne répond pas, Android dessine la même fenêtre.
  var REDEMARRER_MS = 60000;
  var sosDit = null; // dernier état du SOS dit à Android (null : rien dit depuis le chargement)
  var redemarrerEl = null, redemarrerTimer = null, redemarrerLance = false;
  var REDEMARRER_TITRE = 'Redémarrer la tablette ?';
  var REDEMARRER_DETAIL = 'Elle s’éteint puis se rallume toute seule.';

  function sosActif() {
    if (sosEtat) return true;
    return !!callScreen && !callScreen.hasAttribute('hidden') && /\bsos/.test(callScreen.className);
  }

  function construireRedemarrer() {
    redemarrerEl = el2('div', 'redemarrer');
    redemarrerEl.id = 'redemarrer';
    redemarrerEl.setAttribute('hidden', '');
    redemarrerEl.setAttribute('role', 'dialog');
    redemarrerEl.setAttribute('aria-modal', 'true');
    var carte = el2('div', 'redemarrer-carte');
    var titre = el2('h1', 'redemarrer-titre', REDEMARRER_TITRE);
    titre.id = 'redemarrer-titre';
    redemarrerEl.setAttribute('aria-labelledby', 'redemarrer-titre');
    var detail = el2('p', 'redemarrer-detail', REDEMARRER_DETAIL);
    detail.id = 'redemarrer-detail';
    var boutons = el2('div', 'redemarrer-boutons');
    var oui = el2('button', 'redemarrer-btn oui', 'Oui');
    oui.id = 'redemarrer-oui';
    var non = el2('button', 'redemarrer-btn non', 'Non');
    non.id = 'redemarrer-non';
    boutons.appendChild(oui);
    boutons.appendChild(non);
    carte.appendChild(titre);
    carte.appendChild(detail);
    carte.appendChild(boutons);
    redemarrerEl.appendChild(carte);
    // Rien ne passe à l'accueil dessous (pas de photo ouverte par un toucher à côté de la fenêtre).
    on(redemarrerEl, 'click', function (e) { e.stopPropagation(); });
    on(oui, 'click', function () {
      if (redemarrerLance || oui.disabled) return; // double toucher : un seul redémarrage
      redemarrerLance = true;
      oui.disabled = true;
      non.disabled = true;
      clearTimeout(redemarrerTimer);
      titre.textContent = 'La tablette redémarre…';
      var ok = false;
      try { ok = android().redemarrer() === true; } catch (e) { ok = false; }
      if (ok) return; // la tablette s'éteint dans un instant, puis se rallume
      titre.textContent = 'Le redémarrage n’a pas marché.';
      detail.textContent = '';
      redemarrerEl.classList.add('rate'); // plus de boutons grisés : le message seul, bien au milieu
      redemarrerTimer = setTimeout(function () { cacherRedemarrer(); }, 4000);
    });
    on(non, 'click', function () {
      if (non.disabled) return;
      fermerRedemarrage('Non');
    });
    document.body.appendChild(redemarrerEl);
  }

  function cacherRedemarrer() {
    clearTimeout(redemarrerTimer);
    redemarrerLance = false;
    if (redemarrerEl) redemarrerEl.setAttribute('hidden', '');
  }

  // Fermeture sans redémarrer ; Android le note au journal (ligne GARDE-FOU).
  function fermerRedemarrage(pourquoi) {
    if (!redemarrerEl || redemarrerEl.hasAttribute('hidden')) return;
    cacherRedemarrer();
    try { if (android() && android().redemarrageNon) android().redemarrageNon(pourquoi); } catch (e) { }
  }

  function demanderRedemarrage() {
    if (inCall() || sosActif() || etatAppelsInternet()) {
      try { if (android() && android().redemarrageNon) android().redemarrageNon('appel ou SOS en cours'); } catch (e) { }
      return;
    }
    if (!redemarrerEl) construireRedemarrer();
    if (!redemarrerEl.hasAttribute('hidden')) return; // déjà ouverte
    redemarrerLance = false;
    $('redemarrer-titre').textContent = REDEMARRER_TITRE;
    $('redemarrer-detail').textContent = REDEMARRER_DETAIL;
    $('redemarrer-oui').disabled = false;
    redemarrerEl.classList.remove('rate');
    $('redemarrer-non').disabled = false;
    wakeScreen(); // la nuit, l'écran se rallume pour la fenêtre
    closeOverlayForCall(); // un envoi affiché attend dessous sans être compté « vu » ; il revient après « Non »
    show(redemarrerEl, true);
    try { if (android() && android().redemarrageAffiche) android().redemarrageAffiche(); } catch (e) { }
    clearTimeout(redemarrerTimer);
    redemarrerTimer = setTimeout(function () { fermerRedemarrage('sans réponse'); }, REDEMARRER_MS);
  }

  function redemarrageImpossible() {
    if (!redemarrerEl || redemarrerEl.hasAttribute('hidden')) return;
    $('redemarrer-titre').textContent = 'Le redémarrage n’a pas marché.';
    $('redemarrer-detail').textContent = '';
    redemarrerEl.classList.add('rate');
    clearTimeout(redemarrerTimer);
    redemarrerTimer = setTimeout(function () { cacherRedemarrer(); }, 4000);
  }

  // Périodes d'appel du jour, en minutes : un rappel qui tombe pendant un appel attend la fin,
  // et reste affiché d'autant plus longtemps (voir checkReminders).
  var callSpans = [];      // { day, from, to }
  var callSince = null;    // minute du début de l'appel en cours
  function nowMinutes() { var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
  function trackCallSpans() {
    var busy = inCall();
    if (busy && callSince === null) callSince = nowMinutes();
    if (!busy && callSince !== null) {
      callSpans.push({ day: dateKey(new Date()), from: callSince, to: nowMinutes() });
      callSince = null;
      setTimeout(checkReminders, 1500); // le rappel en attente s'affiche dès la fin de l'appel
    }
  }
  // Minutes d'appel tombées dans la fenêtre d'affichage d'un rappel (heure, puis 1 h + ces minutes).
  function callMinutesSince(day, start) {
    var extra = 0;
    var spans = callSpans.concat(callSince === null ? [] : [{ day: dateKey(new Date()), from: callSince, to: nowMinutes() }]);
    for (var i = 0; i < spans.length; i++) {
      var sp = spans[i];
      if (sp.day !== day) continue;
      var end = start + REMINDER_WINDOW_MIN + extra;
      extra += Math.max(0, Math.min(sp.to, end) - Math.max(sp.from, start));
    }
    return extra;
  }

  function suivreAppel() {
    trackCallSpans();
    if (inCall()) stopSlideVideo();
    // Un appel où l'on s'est parlé (vidéo ou carte SIM) vient de finir : Mamie est devant la tablette, l'accueil
    // montre d'abord les photos qu'elle n'a pas encore vues (Tanguy, 17/12 et 21/12).
    var parle = isShown('call-view') || !!(gsm && gsm.enLigne) ||
      (!!callScreen && !callScreen.hasAttribute('hidden') && /state-connected/.test(callScreen.className));
    if (parle) appelParle = true;
    else if (appelParle && !ecranAppelOuvert()) { appelParle = false; nonVuesEnPremier(); }
  }
  var appelParle = false;
  setInterval(suivreAppel, 1000);

  // ---------- Présence : « vue aujourd'hui » ----------
  // Toutes les 15 minutes en journée, la caméra regarde 30 secondes au plus si quelqu'un est devant.
  // Visage vu : la tablette le note (members/{uid}.lastSeen). Personne de vu ni de toucher le matin :
  // la famille reçoit une alerte à midi (côté serveur).
  var PRESENCE_EVERY_MS = 15 * 60000;
  var PRESENCE_LOOK_MS = 30000;
  var lastSeenSent = 0;

  function noteSeen() {
    var now = Date.now();
    if (now - lastSeenSent < 60000) return;
    lastSeenSent = now;
    if (android() && android().seen) android().seen();
  }

  // Un toucher sur l'écran (OK sur un message lu, Appeler…) compte aussi : elle est là.
  document.addEventListener('pointerdown', noteSeen, true);

  function lookForPresence() {
    if (asleep || typeof window.papoteWatchPresence !== 'function') return;
    if (callScreen && !callScreen.hasAttribute('hidden')) return;
    var stop = null;
    var done = false;
    function end() {
      if (done) return;
      done = true;
      try { if (typeof stop === 'function') stop(); } catch (e) { }
    }
    try {
      stop = window.papoteWatchPresence(function () { noteSeen(); end(); });
    } catch (e) { return; }
    setTimeout(end, PRESENCE_LOOK_MS);
  }

  function setupHomeExtras() {
    setInterval(lookForPresence, PRESENCE_EVERY_MS);
    setTimeout(lookForPresence, 60000);
    setupCallButton();
    afficherEssais(); // carte « a essayé de vous appeler » gardée avant une relance
    setTimeout(resumeGsm, 1500);
    setInterval(checkConnection, 30000);
    // Sans internet, on regarde toutes les 3 s : « Pas d'internet » disparaît dès que le réseau revient
    // (Tanguy, 02/11). Un simple appel à Android, sans réseau.
    setInterval(function () { if (offlineSince) checkConnection(); }, 3000);
    setTimeout(checkConnection, 5000);
    setTimeout(checkConnection, 16000);
    setInterval(checkPower, 15000);
    setTimeout(checkPower, 5000);
    var moment = document.createElement('p');
    moment.id = 'moment';
    moment.className = 'moment';
    $('date').parentNode.insertBefore(moment, $('date').nextSibling);
  }

  function setupFamilyExtras() {
    var banner = document.createElement('div');
    banner.id = 'bday-banner';
    banner.className = 'bday-banner';
    banner.setAttribute('hidden', '');
    banner.innerHTML = '<span class="bday-cake"></span><span id="bday-banner-text"></span>';
    $('weather').parentNode.appendChild(banner);
    on(banner, 'click', rouvrirAnniversaire);

    var alert = document.createElement('div');
    alert.id = 'bday-alert';
    alert.className = 'overlay ln bday';
    alert.setAttribute('hidden', '');
    alert.innerHTML = '<div class="ln-main"><div class="ln-wood"><div class="ln-note">' +
      '<img id="bday-face" class="bday-face" alt="" hidden><img class="bday-gateau" src="bg/gateau.svg" alt="">' +
      '<p id="bday-text" class="ln-text size-l"></p><p id="bday-age" class="ln-sign"></p>' +
      '</div></div></div><div class="ln-bar"><div class="ln-actions">' +
      '<button id="bday-call" class="ln-btn bday-call" hidden></button>' +
      '<button id="bday-ok" class="ln-btn ok">OK</button></div></div>';
    document.body.appendChild(alert);
    // À 9 h, la carte arrive pendant que Mamie touche peut-être « Appeler » : « Appeler Léo » est au même endroit de
    // l'écran. Le doigt déjà parti ne lance pas d'appel (même garde que « OK » et « C'est fait », 3e passe, 10/12).
    on($('bday-ok'), 'click', function () { if (!tropTot('bday', this)) closeBirthday(); });
    // Anniversaire d'un proche de l'app (créé tout seul depuis sa date de naissance : membre-<uid>) :
    // « Appeler Léo » à côté de OK.
    on($('bday-call'), 'click', function () {
      if (tropTot('bday', this)) return;
      var b = bdayQueue[0];
      var uid = b && proche(b);
      closeBirthday();
      if (uid) startCall(uid, b.name);
    });

    var face = document.createElement('img');
    var head = document.createElement('div');
    head.id = 'overlay-head';
    head.className = 'ln-head';
    $('overlay-text').parentNode.insertBefore(head, $('overlay-text'));
    $('overlay-play').insertAdjacentHTML('afterbegin', '<span class="play-icon">' + ICONS.play + '</span>');
    $('overlay-media-play').innerHTML = ICONS.play;
    $('overlay-coeur').innerHTML = ICONS.heart;
    // Revoir : un rond avec une flèche (comme le haut-parleur), le texte ne tient pas à côté de OK en largeur.
    $('overlay-replay').insertAdjacentHTML('afterbegin', '<span class="icon">' + ICONS.replay + '</span>');

    face.id = 'overlay-face';
    face.className = 'overlay-face';
    face.setAttribute('alt', '');
    face.setAttribute('hidden', '');
    $('overlay-text').parentNode.insertBefore(face, $('overlay-text'));

    setInterval(checkBirthdays, 30000);
  }

  function onFamily(payload) {
    bootPret('proches');
    faces = payload.faces || {};
    sosOrdre = Array.isArray(payload.sosOrdre) ? payload.sosOrdre : null;
    setReglagesAppel(payload.reglagesAppel);
    setPeople(payload.people);
    sosPrisEnCharge(payload.sosPris);
    prochesLus = true;
    bonjourMontre(false);
    showSosButton(); // SOS caché tant que la famille n'a aucun proche, montré dès le premier
    // Les photos de profil arrivent parfois après l'envoi affiché : on le met à jour. Pas pour un vocal ni une vidéo,
    // sans en-tête (31/12 : le prénom s'ajoutait au-dessus de « Un message vocal de … », en noir sur noir le soir).
    if (overlayPost && (overlayPost.image || (overlayPost.type !== 'voice' && overlayPost.type !== 'video'))) fillHead(overlayPost);
    if (photos.length) renderFrame();
    birthdays = payload.birthdays || [];
    checkBirthdays();
  }

  function onReminders(payload) {
    reminders = payload.reminders || [];
    checkReminders();
  }

  var lastMinute = -1;
  setInterval(function () {
    var m = new Date().getMinutes();
    if (m === lastMinute) return;
    lastMinute = m;
    checkReminders();
  }, 1000);

  // ---------- Garde-fous : jamais de tablette figée chez Mamie (29/10) ----------
  // Note dans le journal de la tablette, envoyé tout de suite à la famille si « urgent ».
  function noteGardeFou(message, urgent) {
    try { if (android() && android().gardeFou) android().gardeFou(message, !!urgent); } catch (e) { }
  }

  // Écran d'appel ou de SOS resté 3 minutes sans aucun changement, alors qu'Android ne connaît
  // aucun appel téléphone et qu'aucune visio n'est en conversation : il se ferme, l'accueil revient.
  // Une conversation (téléphone ou visio) n'est jamais coupée, même longue et immobile. Les photos
  // reçues et les rappels ne sont pas concernés : ils ont leur propre durée d'affichage (watchSeen).
  var GARDE_FOU_MS = 3 * 60000;
  var gardeFou = { cle: '', depuis: 0 };

  function etatAppelsInternet() {
    try { return window.papoteAppelsEtat ? window.papoteAppelsEtat() : ''; } catch (e) { return ''; }
  }

  // Ce qui est à l'écran (et en cours) : le garde-fou compte le temps tant que rien n'en change.
  function cleEcrans() {
    var parts = [];
    var ids = ['call-ring', 'call-view'];
    for (var i = 0; i < ids.length; i++) {
      if ($(ids[i]) && isShown(ids[i])) parts.push(ids[i] + ':' + ($('call-status') ? $('call-status').textContent : ''));
    }
    if (callScreen && !callScreen.hasAttribute('hidden') && !pickerOpen()) {
      parts.push(callScreen.className + ':' + callScreen.textContent);
    }
    var etat = etatAppelsInternet();
    if (etat) parts.push('internet:' + etat);
    if (gsm) parts.push('gsm');
    return parts.join('|');
  }

  function conversationEnCours() {
    try {
      var e = JSON.parse((android() && android().phoneState) ? (android().phoneState() || '{}') : '{}');
      if (e && e.etat && e.etat !== 'fin') return true;
    } catch (x) { }
    return etatAppelsInternet() === 'connecte';
  }

  function gardeFouEcrans() {
    var cle = cleEcrans();
    if (!cle || conversationEnCours()) { gardeFou.cle = ''; return; }
    // « Appeler le 15 » / « Fermer » après un SOS sans réponse : reste jusqu'à ce que Mamie touche (ap16, Tanguy 18/12).
    if (callScreen && /\bsos-urgence\b/.test(callScreen.className) && !callScreen.hasAttribute('hidden')) { gardeFou.cle = ''; return; }
    var now = Date.now();
    if (cle !== gardeFou.cle) { gardeFou.cle = cle; gardeFou.depuis = now; return; }
    if (now - gardeFou.depuis < GARDE_FOU_MS) return;
    gardeFou.cle = '';
    noteGardeFou('GARDE-FOU : écran bloqué 3 min (' + cle.slice(0, 120) + '), retour à l’accueil', true);
    try { if (window.papoteAppelsReset) window.papoteAppelsReset(); } catch (e) { }
    clearInterval(sosTimer);
    if (gsm) gsmClear(); // Android n'a plus d'appel (vérifié par conversationEnCours)
    closeCallScreen();
    showView('view-home');
  }
  setInterval(gardeFouEcrans, 15000);

  // Pouls pour le chien de garde d'Android (Gardien.java) : sans pouls pendant 3 min, la page
  // est rechargée, puis Papote relancée.
  function pouls() {
    try { if (android() && android().pouls) android().pouls(); } catch (e) { }
  }
  setInterval(pouls, 20000);

  // Une fois par semaine, la nuit du samedi au dimanche vers 3 h, la page repart à neuf (mémoire,
  // état resté de travers) : quelques dizaines de Ko (choix de Tanguy, 30/10 : pas chaque nuit).
  // Seulement si elle tourne depuis plus de 12 h, que personne n'a touché l'écran depuis 30 min
  // et que rien n'est en cours.
  var pageNeeA = Date.now();
  var dernierToucher = Date.now();
  document.addEventListener('touchstart', function () { dernierToucher = Date.now(); }, true);
  function rechargementDuDimanche() {
    var now = Date.now();
    var d = new Date();
    if (d.getDay() !== 0 || d.getHours() !== 3) return;
    if (now - pageNeeA < 12 * 3600000 || now - dernierToucher < 30 * 60000) return;
    if (inCall() || fenetreOuverte() || playing || etatAppelsInternet()) return;
    if (document.body.className.indexOf('video-playing') >= 0) return;
    pageNeeA = now; // pas deux fois si le rechargement tarde
    noteGardeFou('Rechargement de la semaine de la page', false);
    location.reload();
  }
  setInterval(rechargementDuDimanche, 60000);

  // ---------- Filet d'accueil (09/12) : aucune fenêtre ne reste pour toujours ----------
  // Chaque fenêtre a déjà sa propre fin (durée d'affichage d'un envoi ou d'un rappel, garde-fou des
  // appels, retour des vues). Ce filet ne compte sur aucune d'elles : si une fenêtre (envoi, rappel,
  // anniversaire, « Redémarrer ? ») ou une lecture (vidéo, vocal) reste 7 minutes sans que rien ne
  // change et sans qu'on touche l'écran, tout est refermé et l'accueil revient. Une vidéo ou un vocal en
  // cours a plus de temps (sa durée plus 2 minutes ; durée inconnue : 15 minutes), jamais sans fin. Encore là 5 secondes
  // après : la page repart à neuf (une fois par heure au plus). Les appels gardent leur garde-fou
  // (3 minutes, jamais pendant une conversation). Une vue restée ouverte 20 minutes sans toucher
  // (son retour automatique perdu) revient aussi à l'accueil.
  var FILET_MS = 7 * 60000, FILET_LECTURE_MS = 15 * 60000, FILET_VUE_MS = 20 * 60000;
  var filet = { cle: '', depuis: 0, toucher: Date.now() };
  function filetToucher() { filet.toucher = Date.now(); }
  document.addEventListener('pointerdown', filetToucher, true);
  document.addEventListener('touchstart', filetToucher, true);

  function cleFenetres() {
    var parts = [];
    var ids = ['overlay', 'reminder-alert', 'bday-alert', 'redemarrer'];
    for (var i = 0; i < ids.length; i++) if ($(ids[i]) && isShown(ids[i])) parts.push(ids[i]);
    if (!parts.length && !playing) return '';
    parts.push(overlayPost ? 'envoi:' + overlayPost.id : '');
    parts.push(alerting ? 'rappel:' + alerting.r.id + ':' + alerting.key + (alerting.early ? ':avant' : '') : '');
    parts.push(playing ? 'lecture:' + playing.post.id : '');
    parts.push(isShown('bday-alert') ? String($('bday-alert').getAttribute('data-id')) : '');
    parts.push(speech);
    return parts.join('|');
  }

  function filetFermer() {
    try { stopAudio(); } catch (e) { }
    try { stopSpeaking(); } catch (e) { }
    try {
      if (overlayPost || isShown('overlay')) {
        var p = overlayPost;
        envoyerCoeur(p);
        if (p && !p.seen) { noterFerme(p.id); passes[p.id] = true; } // comme un envoi fermé sans être vu
        unwatchSeen('overlay');
        overlayPost = null;
        show($('overlay'), false);
      }
    } catch (e) { }
    try {
      if (alerting || isShown('reminder-alert')) {
        if (alerting && alerting.early) { announced[alerting.r.id + '|' + alerting.key] = alerting.r.time; saveMarks(); }
        closeReminder();
      }
    } catch (e) { }
    try { if (isShown('bday-alert')) closeBirthday(); } catch (e) { }
    try { if (redemarrerEl && !redemarrerEl.hasAttribute('hidden')) fermerRedemarrage('sans réponse'); } catch (e) { }
    try { showView('view-home'); } catch (e) { }
  }

  function filetAccueil() {
    var now = Date.now();
    if (inCall() || conversationEnCours()) { filet.cle = ''; filet.toucher = now; return; }
    var cle = cleFenetres();
    if (!cle) {
      filet.cle = '';
      // Une vue (diaporama, jeux…) dont le retour automatique s'est perdu.
      if (!isShown('view-home') && !isShown('view-setup') && now - filet.toucher >= FILET_VUE_MS) {
        filet.toucher = now;
        noteGardeFou('GARDE-FOU : écran resté ouvert 20 min sans toucher, retour à l’accueil', false);
        try { showView('view-home'); } catch (e) { }
      }
      return;
    }
    if (cle !== filet.cle || filet.toucher > filet.depuis) { filet.cle = cle; filet.depuis = now; return; }
    // Une vidéo ou un vocal en cours n'est pas coupé : sa durée connue plus 2 minutes, 15 minutes sinon.
    var limite = FILET_MS;
    if (playing) {
      var duree = Number(playing.post && playing.post.duration) || 0;
      limite = Math.min(30 * 60000, Math.max(FILET_MS, duree > 0 ? duree * 1000 + 2 * 60000 : FILET_LECTURE_MS));
    }
    if (now - filet.depuis < limite) return;
    filet.cle = '';
    noteGardeFou('GARDE-FOU : fenêtre restée ' + Math.round(limite / 60000) + ' min sans changement (' + cle.slice(0, 120) + '), retour à l’accueil', true);
    filetFermer();
    setTimeout(function () {
      if (inCall() || cleFenetres() !== cle) return;
      var dernier = 0;
      try { dernier = +localStorage.getItem('papote.filetRecharge') || 0; } catch (e) { }
      if (Date.now() - dernier < 3600000 && Date.now() >= dernier) return;
      try { localStorage.setItem('papote.filetRecharge', String(Date.now())); } catch (e) { }
      noteGardeFou('GARDE-FOU : fenêtre impossible à refermer, page rechargée', true);
      location.reload();
    }, 5000);
  }
  setInterval(filetAccueil, 15000);

  // ---------- La tablette quitte sa famille ----------
  // Ce que la page gardait d'elle (SOS, envois refermés, rappels faits, carnets de jeux…) est effacé, et la page repart à
  // neuf : la famille suivante ne trouve rien de l'ancienne. Restent les réglages de la tablette elle-même (GARDES). Un
  // SOS ou un appel en cours passe avant : l'oubli attend qu'il soit fini.
  var GARDES = ['papote.angleVisage', 'papote.heureVue', 'papote.filetRecharge'];
  var oubliPrevu = null;
  function oublierLaFamille() {
    clearTimeout(oubliPrevu);
    if (sosActif() || sosDecompteEnCours() || ecranAppelOuvert()) { oubliPrevu = setTimeout(oublierLaFamille, 30000); return; }
    try {
      for (var i = localStorage.length - 1; i >= 0; i--) {
        var k = localStorage.key(i);
        if (k && /^(papote\.|bday-)/.test(k) && GARDES.indexOf(k) < 0) localStorage.removeItem(k);
      }
    } catch (e) { }
    location.reload();
  }

  window.Papote = {
    onStatus: onStatus,
    onPosts: onPosts,
    onWeather: onWeather,
    onVilles: onVilles,
    onReminders: onReminders,
    onFamily: onFamily,
    onVoiceEnded: voiceEnded,
    onSpeech: onSpeech,
    // Essai du son demandé par un proche : il commence, il finit (EssaiSon.java), appels.js répond à son téléphone.
    onEssaiSon: function (e) { if (window.papoteEssaiSon) window.papoteEssaiSon(e || {}); },
    onLeave: function (p) {
      sosRetardOublier();
      // Remise sur « Bienvenue » : Android efface toute la page et la recharge lui-même, une seconde plus tard.
      if (p && p.bienvenue) { if (window.papoteAppelsLeave) window.papoteAppelsLeave(); return; }
      // Sans internet, le départ du compte des appels n'aboutit pas : 8 s au plus, puis la page oublie quand même.
      var fait = false;
      function suite() { if (!fait) { fait = true; oublierLaFamille(); } }
      setTimeout(suite, 8000);
      if (window.papoteAppelsLeave) window.papoteAppelsLeave().then(suite, suite);
    },
    // Famille supprimée ou installation annulée : le compte des appels oublie l'ancienne famille et
    // attendra le prochain jumelage (sa fiche a déjà disparu avec la famille).
    chezPapote: function () { return !!chezPapote; },
    // Bouton « Éteindre pour le colis » de l'écran « Prête pour… » (bienvenue.js) : le même cadre que l'appui de 5 s.
    eteindreColis: function () { ouvrirIdentite(); extinctionColis($('identite')); },
    onFamilyLost: function () {
      sosRetardOublier();
      if (window.papoteAppelsForget) window.papoteAppelsForget();
      oublierLaFamille();
    },
    // Réveil par le serveur (Push.java) : un proche appelle, un ordre, la famille a changé.
    onPush: function (p) { if (window.papoteReveil) window.papoteReveil(p && p.type, p && p.id); },
    // Jeton App Check : Android a fini de chercher un jeton neuf (réussi ou non), appels.js le relit.
    onAppCheck: function () { if (window.papoteAppCheckPret) window.papoteAppCheckPret(); },
    // Appels par la carte SIM (AppelGsm.java) ; gsmEnCours : appels.js refuse une visio pendant ce temps.
    onGsm: onGsm,
    gsmEnCours: function () { return !visioPossible(); },
    sosPlaceVisio: sosPlaceVisio, // une visio sonne pendant que le SOS appelle : il lui laisse la place
    // Une visio sonne pendant le décompte du SOS (appels.js) : le SOS est annulé, la visio s'affiche (Tanguy 19/11).
    sosAnnuleParVisio: function (name) { if (sosDecompteEnCours()) sosAnnulerParAppel(name || '', 'par internet'); },
    closeOverlayForCall: closeOverlayForCall,
    connexionFermee: connexionFermee,
    verifCamera: verifCamera,
    refusPossible: refusPossible,
    essaiAppel: essaiAppel,
    appelEcarte: appelEcarte,
    appelAbouti: appelAbouti,
    goHome: function () { showView('view-home'); },
    // Chargeur branché ou retiré (événement Android, aucune vérification en boucle).
    onPower: function (p) { checkPower(!!(p && p.plugged)); },
    // Volume bas tenu 10 s (MainActivity) : « Redémarrer la tablette ? » Oui / Non.
    demanderRedemarrage: demanderRedemarrage,
    fermerRedemarrage: function () { if (redemarrerEl && !redemarrerLance) cacherRedemarrer(); },
    redemarrageImpossible: redemarrageImpossible,
    extinctionFinie: extinctionFinie,
    repos: function (p) { if (window.PapoteBienvenue) window.PapoteBienvenue.repos(p); }
  };

  // ---------- La nuit, l'écran se met en veille ----------
  // Pendant la veille (21h-6h30 sauf réglage de la famille) : écran noir et luminosité au minimum. Un toucher le rallume 2 minutes ;
  // un rappel ou un appel le rallume tant qu'il est affiché. Un nouvel envoi attend le matin
  // (ou le prochain toucher) pour ne pas allumer l'écran en pleine nuit.

  // Heures de veille réglées par la famille (families/{fid}.veille), en minutes depuis minuit
  // (Sync.java les convertit) ; sans réglage, 23 h - 5 h (le serveur doit avoir le même défaut).
  var VEILLE_DEFAUT = { active: true, de: 23 * 60, a: 5 * 60 }; // Tanguy, 17/11 (avant 21 h - 6 h 30)
  var veille = VEILLE_DEFAUT;

  // Pas de veille tant que les réglages de la famille ne sont pas arrivés (premier onPosts) : au
  // démarrage, la veille par défaut (21 h) éteignait l'écran 2 s avant l'heure de la famille (04/11).
  var veilleRecue = false;
  function setVeille(v) {
    veilleRecue = true;
    veille = v && typeof v.de === 'number' && typeof v.a === 'number'
      ? { active: true, de: v.de, a: v.a } // toujours active (Tanguy, 15/12) : un ancien « active: false » ne compte plus
      : VEILLE_DEFAUT;
  }

  // Minute dans [de, a[, en passant minuit si besoin ; de === a : jamais.
  function inHours(min, from, to) {
    if (from < to) return min >= from && min < to;
    if (from > to) return min >= from || min < to;
    return false;
  }

  function isNight(min) { return veilleRecue && veille.active && heureSure() && inHours(min, veille.de, veille.a); }

  // Couleurs du soir : deux heures avant la veille jusqu'au réveil (19h-6h30 sans réglage),
  // 21h-7h si la veille est coupée.
  function isEvening(min) {
    return veille.active ? inHours(min, (veille.de + 22 * 60) % (24 * 60), veille.a) : inHours(min, 21 * 60, 7 * 60);
  }
  var WAKE_MS = 120000;
  var wakeUntil = 0;
  var asleep = false;
  var sleepScreen = null;
  var sleepFade = null;
  var nuitDeja = false; // déjà passée en veille cette nuit (le fondu ne joue qu'au coucher)

  function somethingToShow() {
    var ids = ['reminder-alert', 'call-ring', 'call-view', 'verif-camera'];
    for (var i = 0; i < ids.length; i++) if ($(ids[i]) && isShown(ids[i])) return true;
    // L'écran d'appel téléphone (.call-out) : sinon, la nuit, l'écran noir de veille le recouvrait.
    if (callScreen && !callScreen.hasAttribute('hidden')) return true;
    return document.body.className.indexOf('video-playing') >= 0;
  }

  function updateSleep() {
    var now = new Date();
    var night = isNight(now.getHours() * 60 + now.getMinutes());
    if (!night) nuitDeja = false;
    // Un jeu ouvert garde ses 5 minutes sans toucher, comme en journée (24/12 : l'écran s'éteignait au bout de 2 minutes
    // pendant qu'elle réfléchissait). Ensuite l'accueil revient (resetIdle), et l'écran s'éteint.
    var delaiJeu = isShown('view-jeux') ? JEUX_MS - WAKE_MS : 0;
    var should = night && Date.now() > wakeUntil + delaiJeu && !somethingToShow();
    if (should === asleep) return;
    asleep = should;
    // Papote relancée la nuit (mise à jour à distance) : le logo du démarrage, sur fond crème, passait par-dessus
    // l'écran noir de veille (jusqu'à 20 s). Il est caché tant que l'écran dort (journée de Mamie rejouée, 2e passe).
    var bootEl = $('boot');
    if (bootEl) bootEl.style.visibility = should ? 'hidden' : '';
    // Coucher du soir : la carte « a essayé de vous appeler » s'en va (A49), elle ne revient pas le lendemain.
    if (should && !nuitDeja) oublierEssais(Date.now());
    // Extinction du soir en fondu de 2 s, comme une lampe qu'on baisse (Tanguy, 2/11) ; le réveil au
    // toucher reste immédiat. La luminosité d'Android baisse à la fin du fondu.
    clearTimeout(sleepFade);
    // Le fondu : seulement au coucher du soir (premier passage en veille de la nuit, tablette déjà
    // démarrée). Rendormie après un toucher ou un appel : tout de suite, comme avant.
    var fondu = should && bootDone && !nuitDeja;
    if (should) nuitDeja = true;
    if (should && !fondu) {
      sleepScreen.style.transition = 'none';
      sleepScreen.style.opacity = '1';
      sleepScreen.style.display = 'block';
      if (android() && android().setSleep) android().setSleep(true);
    } else if (should) {
      sleepScreen.style.transition = 'none';
      sleepScreen.style.opacity = '0';
      sleepScreen.style.display = 'block';
      void sleepScreen.offsetWidth;
      sleepScreen.style.transition = 'opacity 2s ease-in';
      sleepScreen.style.opacity = '1';
      sleepFade = setTimeout(function () { if (asleep && android() && android().setSleep) android().setSleep(true); }, 2000);
    } else {
      sleepScreen.style.transition = 'none';
      sleepScreen.style.opacity = '0';
      sleepScreen.style.display = 'none';
    }
    if (should) showView('view-home');
    // Carte d'anniversaire ouverte au coucher : elle se ferme (elle restait sous l'écran noir, 4e passe, 10/12).
    if (should && $('bday-alert') && isShown('bday-alert')) closeBirthday();
    // Envoi affiché au moment de la veille : il attend, sans être compté comme vu (comme pour un appel).
    if (should) closeOverlayForCall();
    else if (!overlayPost && overlayQueue.length && !envoiAttend()) nextOverlay();
    if (!should && android() && android().setSleep) android().setSleep(false);
  }

  function wakeScreen() {
    wakeUntil = Date.now() + WAKE_MS;
    updateSleep();
  }

  function setupSleep() {
    sleepScreen = document.createElement('div');
    sleepScreen.style.cssText = 'display:none;position:fixed;top:0;right:0;bottom:0;left:0;z-index:1000;background:#000';
    // Horloge douce la nuit : une grande heure très sombre, pour savoir l'heure au réveil.
    var nightClock = document.createElement('div');
    nightClock.className = 'night-clock';
    sleepScreen.appendChild(nightClock);
    function tickNight() {
      var d = new Date();
      setText(nightClock, d.getHours() + ':' + pad(d.getMinutes()));
    }
    tickNight();
    setInterval(tickNight, 20000);
    document.body.appendChild(sleepScreen);
    // Le toucher qui rallume l'écran ne déclenche rien d'autre.
    on(sleepScreen, 'touchstart', function (e) { e.preventDefault(); e.stopPropagation(); wakeScreen(); });
    on(document, 'touchstart', function () { if (!asleep) wakeUntil = Date.now() + WAKE_MS; });
    setInterval(updateSleep, 1000);
    updateSleep();
    // Sans réglages de la famille au bout de 10 s (pas encore de copie sur la tablette), la veille par
    // défaut s'applique quand même.
    setTimeout(function () { veilleRecue = true; }, 10000);
  }

  // ---------- Événements ----------

  // Photo suivante sur l'accueil, au rythme choisi par la famille (frameMs) : relu à chaque photo, et repris tout de
  // suite quand la famille change la vitesse (setOptions).
  // ---------- Le tour de l'accueil : environ 30 minutes, quelle que soit la vitesse (Tanguy, 29/12) ----------
  // Avant : les 20 dernières photos en boucle, 4 minutes. Chaque photo déjà vue passe une fois par tour, les plus
  // récentes d'abord choisies : 150 à la vitesse normale, 75 en lent, 250 en rapide. Une photo pas encore vue, même
  // très ancienne, passe 3 fois jusqu'à être vue, puis comme les autres. Les pas vues ne prennent jamais plus de la
  // moitié du tour : au-delà d'une place sur dix en triple, elles passent une fois, à tour de rôle d'un tour à l'autre.
  // C'est la seule règle pour les pas vues (elle remplace le retour chaque jour pendant 7 jours du 26/12) ; juste après un
  // appel ou un envoi, elles passent en plus tout de suite (nonVuesEnPremier).
  // 20 photos ou moins : la simple boucle (4 minutes), où tout revient déjà souvent.
  var TOUR_MS = 30 * 60000, TOUR_FOIS = 3;
  function tourAccueil(liste, rythme, numero) {
    var i, k, places = Math.round(TOUR_MS / rythme), vues = [], pasVues = [];
    if (liste.length <= 20) return liste.slice();
    for (i = 0; i < liste.length; i++) (liste[i].seen ? vues : pasVues).push(liste[i]);
    var triples = pasVues.splice(0, Math.floor(places / 10));
    var simples = [], n = Math.min(pasVues.length, Math.floor(places / 5));
    for (i = 0; i < n; i++) simples.push(pasVues[(numero * n + i) % pasVues.length]);
    vues = vues.slice(0, places - triples.length * TOUR_FOIS - n);
    var tour = [];
    for (k = 0; k < TOUR_FOIS; k++) {
      // Trois parties : dans chacune, toutes les pas vues en triple, et un tiers des autres, des récentes aux anciennes.
      var devant = triples.slice(), fond = [];
      for (i = k; i < simples.length; i += TOUR_FOIS) devant.push(simples[i]);
      for (i = k; i < vues.length; i += TOUR_FOIS) fond.push(vues[i]);
      var f = 0;
      for (i = 0; i < devant.length; i++) {
        tour.push(devant[i]);
        while (f < Math.round((i + 1) * fond.length / devant.length)) tour.push(fond[f++]);
      }
      while (f < fond.length) tour.push(fond[f++]);
    }
    return tour;
  }
  var tour = null; // { suite: [photos], pos, numero, tete, rythme, total, passees }
  function clePhoto(p) { return p.id + '|' + p.image; }
  // La photo suivante de l'accueil (son rang dans « photos »).
  function photoSuivanteAccueil() {
    var rangs = {}, i, tete = photos[0].id, rythme = frameMs();
    for (i = 0; i < photos.length; i++) rangs[clePhoto(photos[i])] = i;
    for (var essai = 0; essai < 2; essai++) {
      // Nouvelle photo, vitesse changée, ou bien plus de photos (reprises en Wi-Fi) : un tour neuf.
      if (!tour || tour.tete !== tete || tour.rythme !== rythme || photos.length > tour.total + 20 || tour.pos >= tour.suite.length) {
        var numero = tour ? tour.numero + 1 : 0;
        tour = { suite: tourAccueil(photos, rythme, numero), pos: 0, numero: numero, tete: tete, rythme: rythme, total: photos.length, passees: {} };
        if (photos[frameIndex]) tour.passees[clePhoto(photos[frameIndex])] = true; // à l'écran en ce moment
      }
      while (tour.pos < tour.suite.length) {
        var cle = clePhoto(tour.suite[tour.pos++]), rang = rangs[cle];
        if (rang === undefined) continue; // effacée par la famille
        if (tour.passees[cle] && photos[rang].seen) continue; // vue depuis : plus de répétition
        if (rang === frameIndex && photos.length > 1) continue; // déjà à l'écran
        tour.passees[cle] = true;
        return rang;
      }
    }
    return (frameIndex + 1) % photos.length;
  }

  var cadreTimer = null, cadreRythme = 0;
  function planifierCadre() {
    clearTimeout(cadreTimer);
    cadreRythme = frameMs();
    cadreTimer = setTimeout(function () {
      planifierCadre();
      // La nuit, sous l'écran noir, la photo de l'accueil ne change plus : chaque changement relançait
      // un fondu et un zoom de 12 s (FRAME_MS = 12 s, donc une animation sans fin) que personne ne voit.
      if (!photos.length || !isShown('view-home') || asleep || nonVues) return; // photos pas vues d'abord : leur propre rythme (ap08)
      frameIndex = photoSuivanteAccueil();
      renderFrame();
    }, cadreRythme);
  }

  function start() {
    fillIcons();
    setupSleep();
    setupFamilyExtras();
    setupHomeExtras();
    tick();
    tick();
    setInterval(tick, 1000);
    planifierCadre();

    on(document, 'touchstart', resetIdle);
    // Un toucher (OK, Écouter…) arrête aussi le carillon d'arrivée, pas seulement le visage vu.
    on(document, 'touchstart', function () {
      try { if (android() && android().carillonStop) android().carillonStop(); } catch (e) { }
    });
    on(document, 'mousedown', resetIdle);
    var homes = document.querySelectorAll('[data-home]');
    for (var i = 0; i < homes.length; i++) {
      on(homes[i], 'click', function () { stopAudio(); showView('view-home'); });
    }
    on($('home-frame'), 'click', function () { openPhotos(frameIndex); });
    on($('reminder-done'), 'click', function () { if (!tropTot('reminder', this)) confirmReminder(); });
    on($('overlay-play'), 'click', listenOverlay);
    // Vocal ou vidéo : toucher l'illustration lance aussi la lecture.
    on(document.querySelector('#overlay .ln-wood'), 'click', function () {
      if (overlayPost && (overlayPost.audio || overlayPost.video) && isShown('ln-playzone')) listenOverlay();
    });
    on($('overlay-replay'), 'click', replayOverlay);
    // Vidéo : toucher son image la lance aussi (ou la relance).
    on($('overlay-media-play'), 'click', function () {
      if (playing) return;
      if (isShown('ln-playzone')) listenOverlay(); else replayOverlay();
    });
    on($('player'), 'ended', voiceEnded);
    // Flèche de droite = on avance, comme le diaporama tout seul : vers les plus anciennes. Flèche de gauche = on revient
    // vers les plus récentes (Tanguy, 11/12 : avant c'était l'inverse, et de la plus récente « suivante » sautait à la plus ancienne).
    on($('photo-prev'), 'click', newerPhoto);
    on($('photo-next'), 'click', olderPhoto);
    on($('overlay-close'), 'click', function () {
      if (tropTot('overlay', this)) return;
      if (photoSuivante()) return;
      if (overlayPhotos && Date.now() - overlayPhotos.dernierOk < 1000) return; // double toucher sur la dernière « Suivante »
      stopAudio();
      envoyerCoeur(overlayPost);
      if (overlayPost) markSeen(overlayPost);
      nextOverlay();
    });
    on($('overlay-coeur'), 'click', toucherCoeur);

    // Plusieurs photos (Tanguy, 24/11) : toucher la photo ou le mot, n'importe où sauf sur un bouton, montre la
    // suivante, en boucle, et compte l'envoi « vu » (elle est forcément là). Ce toucher ne ferme jamais l'envoi : seul OK le fait.
    on($('overlay'), 'click', function (ev) {
      var e = overlayPhotos, c = ev.target;
      if (!e || overlayPost !== e.post) return;
      for (; c && c !== this; c = c.parentNode) if (c.tagName === 'BUTTON' || c.id === 'overlay-actions') return;
      var now = Date.now();
      if (now - e.dernierOk < 1000) return; // double toucher : une seule photo passée
      e.dernierOk = now;
      markSeen(e.post); // elle a touché : elle est là, l'envoi est « vu »
      montrerPhotoEnvoi((e.n + 1) % e.liste.length);
      relancerTourPhotos();
    });

    // Veille : on signale à l'app que Mamie utilise la tablette (au plus une fois par minute).
    var lastTouch = 0;
    on(document, 'touchstart', function () {
      var now = Date.now();
      if (now - lastTouch < 60000) return;
      lastTouch = now;
      if (android() && android().touched) android().touched();
    });

    // Glisser le doigt sur la photo pour passer à la suivante.
    var startX = null;
    on($('photo-stage'), 'touchstart', function (e) { startX = e.touches[0].clientX; restartSlides(); });
    // Flèches et « Accueil » effacés (4 s sans toucher) : le premier toucher ne fait que les faire revenir. Avant, ils
    // revenaient au début du toucher, et le toucher tombait sur le bouton revenu à cet endroit : une photo passée ou le
    // retour à l'accueil sans l'avoir voulu (Tanguy, 11/12). Glisser le doigt marche comme avant.
    var reveil = false, reveilFin = null;
    on($('view-photos'), 'touchstart', function () {
      clearTimeout(reveilFin);
      reveil = /\bcalm\b/.test($('view-photos').className);
      wakeArrows();
    });
    var finReveil = function () { clearTimeout(reveilFin); reveilFin = setTimeout(function () { reveil = false; }, 700); };
    on($('view-photos'), 'touchend', finReveil);
    on($('view-photos'), 'touchcancel', finReveil);
    $('view-photos').addEventListener('click', function (e) {
      if (!reveil) return;
      reveil = false;
      for (var c = e.target; c && c !== this; c = c.parentNode) {
        if (c.tagName === 'BUTTON') { e.stopPropagation(); e.preventDefault(); return; }
      }
    }, true);
    on($('photo-stage'), 'touchend', function (e) {
      if (startX === null) return;
      var dx = e.changedTouches[0].clientX - startX;
      startX = null;
      if (Math.abs(dx) < 60) return;
      // Même sens que les flèches : le doigt va vers la gauche (on tourne la page) = plus ancienne ; vers la droite = plus récente.
      if (dx > 0) newerPhoto(); else olderPhoto();
    });

    showView('view-home');
    if (android()) android().ready();
    pouls();

    // Appels vidéo : seulement si le navigateur de la tablette sait faire de la vidéo (Android 5+).
    var probe = document.createElement('script');
    if ('noModule' in probe && window.RTCPeerConnection && navigator.mediaDevices) {
      var calls = document.createElement('script');
      calls.type = 'module';
      calls.src = 'appels.js';
      // Tout le code des appels est dans la tablette (Firebase compris, vendor/firebase, depuis le 09/12) : il se
      // charge sans internet. Filet gardé : si le chargement échoue quand même, la page se recharge au retour d'internet.
      calls.onerror = function () { appelsKo = true; console.warn('Appels : chargement impossible'); };
      document.body.appendChild(calls);
    }
  }

  // ---------- Identité de la tablette (geste caché, Tanguy 11/11) ----------
  // Appui de 5 s sur l'heure (accueil ou écran d'installation) : petit cadre « T-003 · n° de série ·
  // famille · version », qui se ferme seul après 10 s ou d'un toucher. Pour Tanguy : retrouver une tablette
  // revenue ou vérifier la bonne tablette avant de fermer le carton, même si l'autocollant est arraché.
  // Rien ne change pour Mamie si elle le déclenche par hasard : rien n'est modifié, rien ne sort de l'écran.
  var IDENTITE_APPUI_MS = 5000;
  var IDENTITE_DUREE_MS = 10000;
  var identiteTimer = null;
  var identiteFermeture = null;
  var identiteDepart = null;

  function identiteTexte() {
    var info = {};
    try { info = JSON.parse((android() && android().identite && android().identite()) || '{}') || {}; } catch (e) { info = {}; }
    return {
      ref: info.ref || 'Numéro T- pas encore reçu',
      serie: info.serie ? 'N° de série ' + info.serie : 'N° de série inconnu',
      famille: familyName ? 'Famille : ' + familyName : 'Pas encore reliée à une famille',
      version: info.version ? 'Papote ' + info.version : '',
      // Reliée à une famille (d'après Android, ou d'après la page si Android ne le dit pas encore).
      reliee: info.famille === undefined ? !!familyName : !!info.famille
    };
  }

  function fermerIdentite() {
    clearTimeout(identiteFermeture);
    var cadre = $('identite');
    if (cadre) cadre.parentNode.removeChild(cadre);
  }

  function ouvrirIdentite() {
    fermerIdentite();
    var t = identiteTexte();
    var cadre = document.createElement('div');
    cadre.id = 'identite';
    cadre.className = 'identite';
    cadre.setAttribute('role', 'status');
    var lignes = [['identite-ref', t.ref], ['', t.serie], ['', t.famille], ['identite-version', t.version]];
    for (var i = 0; i < lignes.length; i++) {
      if (!lignes[i][1]) continue;
      var p = document.createElement('p');
      if (lignes[i][0]) p.className = lignes[i][0];
      p.textContent = lignes[i][1];
      cadre.appendChild(p);
    }
    // Tablette en stock (pas encore reliée) : dernière étape de « Préparer l'envoi ».
    if (!t.reliee && android() && android().eteindrePourColis) {
      var eteindre = document.createElement('button');
      eteindre.type = 'button';
      eteindre.className = 'identite-bouton';
      eteindre.textContent = 'Éteindre pour le colis';
      eteindre.addEventListener('click', function (e) { e.stopPropagation(); extinctionColis(cadre); });
      cadre.appendChild(eteindre);
    }
    // Consignes d'extinction affichées : un toucher à côté ne les efface pas (« Annuler » est là pour ça).
    cadre.addEventListener('click', function (e) { e.stopPropagation(); if (!cadre.getAttribute('data-garde')) fermerIdentite(); });
    document.body.appendChild(cadre);
    identiteFermeture = setTimeout(fermerIdentite, IDENTITE_DUREE_MS);
  }

  // ---------- Éteindre pour le colis (Tanguy, 06/12) ----------
  // En kiosque, le bouton marche/arrêt n'a pas de menu : Android le rend pour 10 min (une seule fois, le kiosque
  // revient au rallumage), si la batterie a au moins 50 %. Sinon : « Branchez-la d'abord », et « Réessayer ».
  // Le cadre reste ouvert tant que les consignes sont utiles (10 min au plus) ; « Annuler » retire le menu.
  var EXTINCTION_MS = 10 * 60000;
  var EXTINCTION_ANTI_DOUBLE_MS = 700;

  function ligneIdentite(cadre, classe, texte) {
    var p = document.createElement('p');
    if (classe) p.className = classe;
    p.textContent = texte;
    cadre.appendChild(p);
    return p;
  }

  function boutonIdentite(cadre, texte, principal, action) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'identite-bouton' + (principal ? ' identite-principal' : '');
    b.textContent = texte;
    // Double toucher sur « Éteindre pour le colis » : le 2e tombait sur « Annuler », apparu au même endroit, et
    // refermait tout sans rien dire. Un bouton qui vient d'apparaître ne répond qu'après un court instant.
    var apparu = Date.now();
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      if (Math.abs(Date.now() - apparu) < EXTINCTION_ANTI_DOUBLE_MS) return;
      action();
    });
    cadre.appendChild(b);
    return b;
  }

  function extinctionColis(cadre) {
    var r = {};
    try { r = JSON.parse(android().eteindrePourColis() || '{}') || {}; } catch (e) { r = {}; }
    clearTimeout(identiteFermeture);
    while (cadre.firstChild) cadre.removeChild(cadre.firstChild);
    cadre.className = 'identite identite-colis';
    if (r.ok) cadre.setAttribute('data-garde', '1'); else cadre.removeAttribute('data-garde');
    var pourcent = typeof r.batterie === 'number' && r.batterie >= 0 ? 'Batterie à ' + r.batterie + '\u00a0%. ' : '';
    if (r.ok) {
      ligneIdentite(cadre, 'identite-titre', 'Prête pour le colis');
      // Encore sur son chargeur : le dire d'abord (elle part dans le carton sans son câble branché).
      ligneIdentite(cadre, '', (r.branchee ? 'Débranchez-la, puis appuyez' : 'Appuyez') + ' 3 secondes sur le bouton marche/arrêt, sur le côté, puis touchez «\u00a0Éteindre\u00a0».');
      ligneIdentite(cadre, 'identite-version', pourcent + 'Possible pendant ' + (r.minutes || 10) + ' minutes. Le Wi-Fi est oublié en s’éteignant. Au rallumage, Papote revient seule.');
      boutonIdentite(cadre, 'Annuler', false, function () {
        try { android().annulerExtinction(); } catch (e) { }
        fermerIdentite();
      });
      identiteFermeture = setTimeout(fermerIdentite, EXTINCTION_MS);
    } else if (r.raison === 'batterie') {
      ligneIdentite(cadre, 'identite-titre', 'Branchez-la d’abord');
      ligneIdentite(cadre, '', pourcent + 'Il faut au moins ' + (r.minimum || 50) + '\u00a0% pour le voyage.');
      boutonIdentite(cadre, 'Réessayer', true, function () { extinctionColis(cadre); });
      identiteFermeture = setTimeout(fermerIdentite, IDENTITE_DUREE_MS * 3);
    } else {
      // Déjà reliée à une famille (le cadre était ouvert d'avant), ou Android n'a pas répondu.
      ligneIdentite(cadre, 'identite-titre', r.raison === 'famille' ? 'Tablette déjà chez sa famille' : 'Pas possible pour l’instant');
      ligneIdentite(cadre, '', r.raison === 'famille' ? 'Elle reste allumée.' : 'Réessayez dans un instant.');
      if (r.raison !== 'famille') boutonIdentite(cadre, 'Réessayer', true, function () { extinctionColis(cadre); });
      identiteFermeture = setTimeout(fermerIdentite, IDENTITE_DUREE_MS);
    }
  }

  // Android a retiré le menu (10 min passées, ou tablette entrée dans une famille entre-temps) : les consignes
  // ne restent pas à l'écran alors que le bouton marche/arrêt ne fait plus rien.
  function extinctionFinie() {
    var cadre = $('identite');
    if (cadre && cadre.getAttribute('data-garde')) fermerIdentite();
  }

  function annulerAppuiIdentite() {
    clearTimeout(identiteTimer);
    identiteTimer = null;
    identiteDepart = null;
  }

  function point(e) {
    var t = e.touches && e.touches[0];
    return t ? { x: t.clientX, y: t.clientY } : { x: e.clientX, y: e.clientY };
  }

  function debutAppuiIdentite(e) {
    if (identiteTimer) return; // toucher puis souris imitée : un seul décompte
    identiteDepart = point(e);
    identiteTimer = setTimeout(function () { identiteTimer = null; identiteDepart = null; ouvrirIdentite(); }, IDENTITE_APPUI_MS);
  }

  function bougeIdentite(e) {
    if (!identiteTimer || !identiteDepart) return;
    var p = point(e);
    if (Math.abs(p.x - identiteDepart.x) > 30 || Math.abs(p.y - identiteDepart.y) > 30) annulerAppuiIdentite();
  }

  // Zones du geste : l'heure de l'accueil et de l'écran d'installation ; sur l'écran « Bienvenue »
  // (tablette en stock, pas encore reliée), qui n'a pas d'heure, le logo Papote en haut à gauche.
  // Écoute sur tout le document : l'écran « Bienvenue » est reconstruit à chaque étape.
  function zoneIdentite(el) {
    for (; el && el.nodeType === 1; el = el.parentNode) {
      if (el.id === 'clock' || el.id === 'setup-clock') return true;
      var c = ' ' + (el.className && el.className.baseVal == null ? el.className : '') + ' ';
      if (c.indexOf(' welcome-logo ') >= 0 || c.indexOf(' welcome-brand ') >= 0) return true;
    }
    return false;
  }
  function siZone(f) { return function (e) { if (zoneIdentite(e.target)) f(e); }; }
  document.addEventListener('touchstart', siZone(debutAppuiIdentite), true);
  document.addEventListener('mousedown', siZone(debutAppuiIdentite), true);
  document.addEventListener('touchmove', bougeIdentite, true);
  document.addEventListener('mousemove', bougeIdentite, true);
  document.addEventListener('touchend', annulerAppuiIdentite, true);
  document.addEventListener('touchcancel', annulerAppuiIdentite, true);
  document.addEventListener('mouseup', annulerAppuiIdentite, true);

  // ---------- Rien de brusque (01/12) ----------
  // Un écran entier (appel, « Qui voulez-vous appeler ? », SOS, envoi, rappel) arrive en fondu au lieu de remplacer
  // l'accueil d'un coup, et repart en fondu (un voile de sa couleur s'efface). D'un écran entier à un autre (« X vous
  // appelle » → appel), rien : on verrait l'accueil au travers. On ne fait que regarder l'attribut hidden : aucun
  // état ne change, rien n'attend la fin du fondu (0,25 s, opacité seule : ni réseau ni travail de fond).
  var COUCHES = '.call-out, #call-ring, #call-view, #overlay, #reminder-alert, #bday-alert';
  var coucheVue = false, coucheFond = null, coucheEntree = 0;
  function coucheVisible() {
    var l = document.querySelectorAll(COUCHES);
    for (var i = l.length - 1; i >= 0; i--) if (!l[i].hasAttribute('hidden')) return l[i];
    return null;
  }
  function douxCouches() {
    placerBatterie(); // un appel s'ouvre ou se ferme : l'étiquette « Branchez vite » le suit
    var c = coucheVisible();
    if (c) {
      if (!coucheVue) {
        c.classList.remove('entre-doux');
        void c.offsetWidth;
        c.classList.add('entre-doux');
        coucheEntree = Date.now();
      }
      var st = getComputedStyle(c);
      coucheFond = { couleur: st.backgroundColor, image: st.backgroundImage };
    } else if (coucheVue && coucheFond && !asleep) { // la nuit, rien ne s'éclaire sur l'écran noir
      var v = document.createElement('div');
      v.className = 'voile-sortie';
      v.setAttribute('aria-hidden', 'true');
      v.style.backgroundColor = coucheFond.couleur;
      v.style.backgroundImage = coucheFond.image;
      document.body.appendChild(v);
      setTimeout(function () { if (v.parentNode) v.parentNode.removeChild(v); }, 320);
    }
    coucheVue = !!c;
  }
  // Dans l'écran d'appel déjà affiché, ce qui change (« Appel vers Julie… » → « Ça sonne… », page suivante des
  // visages) arrive en fondu ; ce qui reste pareil (le visage, « Raccrocher ») ne clignote pas.
  function douxContenu(ecran) {
    if (!window.MutationObserver) return;
    new MutationObserver(function (recs) {
      if (ecran.hasAttribute('hidden') || Date.now() - coucheEntree < 60) return;
      var partis = {}, i, j;
      for (i = 0; i < recs.length; i++) for (j = 0; j < recs[i].removedNodes.length; j++) {
        var r = recs[i].removedNodes[j];
        if (r.nodeType === 1) partis[r.outerHTML] = true;
      }
      for (i = 0; i < recs.length; i++) for (j = 0; j < recs[i].addedNodes.length; j++) {
        var n = recs[i].addedNodes[j];
        if (n.nodeType === 1 && n.parentNode === ecran && !partis[n.outerHTML]) n.classList.add('arrive-doux');
      }
    }).observe(ecran, { childList: true });
  }
  // Un mot à tiret ne se coupe jamais après son tiret : « Marie- / Claude », « T- / 004 », « Wi- / Fi » (Tanguy, 29/12). Une
  // seule règle pour tous les textes, posés maintenant ou plus tard : le mot va dans un <mot-entier> (tablette.css). Le texte
  // lu ne change pas. Exceptions : les tuiles de « Qui voulez-vous appeler ? », trop étroites (le prénom y reste écrit
  // en grand, sur deux lignes), et les mots de plus de 17 caractères (12 dans la signature d'un envoi).
  var A_TIRET = /([^\s\-\/@.,;:!?()«»"'’]+(?:-[^\s\-\/@.,;:!?()«»"'’]+)+)/;
  function motEntier(m, max) { return m.length <= max && /^[A-ZÀ-Þ]/.test(m); }
  function garderEntier(noeud) {
    var parent = noeud.parentNode, p, i, trouve = false, max = 17;
    if (!parent || noeud.data.indexOf('-') < 0) return;
    for (p = parent; p && p !== document.body; p = p.parentNode) {
      if (p.id === 'view-jeux') return; // Loisirs : textes mis en page à la ligne près, sans nom de la famille (« Franche-Comté » débordait)
      if (/^(mot-entier|script|style|textarea|option|svg)$/i.test(p.nodeName) || /\b(call-person-name|nom-entier)\b/.test(p.className)) return;
      if (/\bln-sign\b/.test(p.className)) max = 12; // signature à côté d'une photo : colonne étroite
    }
    var morceaux = noeud.data.split(A_TIRET);
    for (i = 1; i < morceaux.length; i += 2) if (motEntier(morceaux[i], max)) trouve = true;
    if (!trouve) return;
    var bouts = document.createDocumentFragment();
    for (i = 0; i < morceaux.length; i++) {
      if (!morceaux[i]) continue;
      if (i % 2 && motEntier(morceaux[i], max)) {
        var e = document.createElement('mot-entier');
        e.appendChild(document.createTextNode(morceaux[i]));
        bouts.appendChild(e);
      } else bouts.appendChild(document.createTextNode(morceaux[i]));
    }
    // Rangée (flex) : chaque bout y deviendrait une case à part, le texte reste donc d'un seul tenant.
    if (bouts.childNodes.length > 1 && /flex|grid/.test(getComputedStyle(parent).display)) {
      var tout = document.createElement('texte-entier');
      tout.appendChild(bouts);
      bouts = tout;
    }
    parent.replaceChild(bouts, noeud);
  }
  function garderEntiers(racine) {
    if (racine.nodeType === 3) { garderEntier(racine); return; }
    if (racine.nodeType !== 1 || racine.textContent.indexOf('-') < 0) return;
    var noeuds = [], i, marche = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT, null, false);
    while (marche.nextNode()) if (marche.currentNode.data.indexOf('-') >= 0) noeuds.push(marche.currentNode);
    for (i = 0; i < noeuds.length; i++) garderEntier(noeuds[i]);
  }
  if (window.MutationObserver) {
    garderEntiers(document.body);
    new MutationObserver(function (recs) {
      for (var i = 0; i < recs.length; i++) {
        if (recs[i].type === 'characterData') { garderEntier(recs[i].target); continue; }
        for (var j = 0; j < recs[i].addedNodes.length; j++) if (document.body.contains(recs[i].addedNodes[j])) garderEntiers(recs[i].addedNodes[j]);
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
    new MutationObserver(douxCouches).observe(document.body, { attributes: true, attributeFilter: ['hidden'], subtree: true });
  }

  start();
})();
