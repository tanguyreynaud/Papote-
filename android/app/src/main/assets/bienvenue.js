/*
 * Écrans de la tablette avant l'accueil, chez le client. Rien à toucher jusqu'à l'accueil (Tanguy, 09/12) :
 * plus de « Bienvenue / Commencer », plus d'étapes, plus de « Retour ».
 * 1. « Je cherche le réseau… » : le réseau mobile d'abord (toute tablette a une carte SIM). Au bout de 90 s sans
 *    internet, l'écran donne le niveau du réseau mobile et un seul conseil : près d'une fenêtre. Le Wi-Fi n'est
 *    qu'un lien discret pour qui a une box. La tablette cherche sans fin et passe à la suite toute seule.
 * 2. « On prépare votre tablette… » jusqu'à ce que le serveur la relie à sa famille. Rien à scanner, aucun code
 *    à taper : seul Papote relie une tablette (décision de Tanguy du 12/11).
 *    Rien trouvé en une minute : « Recommencer » ou « Éteindre » (Tanguy, 29/12). Vu par Papote seulement : une
 *    tablette de client est reliée avant l'envoi.
 * 3. « Bonjour Emma » : une fois, quand la tablette entre dans sa famille, 6 s, puis l'accueil.
 * Tablette sur box, sans carte SIM (Tanguy, 23/12) : « Bonjour Emma » d'abord, avec « Commencer » (le prénom est déjà
 * dans la tablette, posé pendant la préparation du colis), puis « Le Wi-Fi de votre box », puis « Nous chargeons votre
 * famille… », puis l'accueil, sans deuxième « Bonjour ».
 * Pas branchée à la fin de « Bonjour » : « Branchez la tablette » avant la suite, box ou carte SIM (Tanguy, 29/12).
 * Les étapes viennent d'Android (Sync.java, état « welcome »).
 */
(function () {
  'use strict';

  // « de » ou « d' » devant un prénom ou une ville : « d'Anne », « de Julie » (audit du 26/11, Tanguy 27/11).

  function android() { return window.PapoteAndroid; }
  // Temps écoulé, jamais l'heure : partie batterie vide, la tablette se remet à l'heure dès qu'internet arrive, et ce saut
  // disait « C'est plus long que prévu » tout de suite (1/01).
  function maintenant() { return window.performance.now(); }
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
    box.appendChild(head);
    box.appendChild(el('h1', 'welcome-title', title));
    if (subtitle) box.appendChild(el('p', 'welcome-sub', subtitle));
    root.appendChild(card);
    return box;
  }

  // Plus de voix du guide ni de haut-parleur (Tanguy, 23/12 : au premier allumage, une voix « fait plus peur
  // qu'autre chose »). Les écrans se lisent seuls.

  // Un bouton d'installation ne fait qu'une étape : touché deux fois de suite (double clic), la 2e touche est ignorée
  // pendant 1,5 s, pour ne jamais envoyer deux fois le même ordre à Android (vérifié par node galerie.js --double).
  function button(text, cls, onClick) {
    var b = el('button', 'welcome-btn ' + (cls || ''), text);
    var dernier = -1500;
    // Une touche double n'agit qu'une fois (1,5 s), sauf les flèches de la liste : on peut en passer plusieurs pages de suite.
    var repete = /(^| )page( |$)/.test(cls || '');
    b.addEventListener('click', function (e) {
      var t = maintenant();
      if (!repete && t - dernier < 1500) return;
      dernier = t;
      if (onClick) onClick.call(this, e);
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
  // Carte SIM là mais pas prête (elle démarre après Papote) : on cherche, sans parler de box. Au-delà, elle est bloquée.
  var SIM_ATTENTE_MS = 30000;
  var chercheDepuis = 0;

  // Wi-Fi de la maison déjà donné (mot de passe accepté) : tablette rallumée ou box coupée avant la fin de l'arrivée, on
  // la laisse se reconnecter (1/01 : l'écran redemandait le Wi-Fi tout de suite). Oublié au prochain passage chez Papote.
  var CLE_WIFI = 'papote.wifiDonne';
  function wifiDonne() { try { return localStorage.getItem(CLE_WIFI) === '1'; } catch (e) { return false; } }
  function noterWifi(oui) { try { if (oui) localStorage.setItem(CLE_WIFI, '1'); else localStorage.removeItem(CLE_WIFI); } catch (e) { } }

  // Wi-Fi choisi ici, sur cet écran. « Éteindre pour le colis » oublie tout : c'était celui de Papote (« Reprendre le
  // colis », 1/01), et le client lisait « Je cherche votre Wi-Fi… » avant d'en avoir donné un.
  var essaye = '';
  function oublierWifi() { essaye = ''; noterWifi(false); }

  function aInternet(s) { return !!(s.internet && (s.mobile || s.wifi)); }

  // Premier allumage chez le client d'une tablette sans carte SIM : elle marche sur la box (Tanguy, 23/12).
  function surBox(s) {
    if (!s || s.step !== 'voyage') return false;
    var r = wifiState();
    return !!r.simAbsente && !r.sim;
  }
  // « Bonjour » attend « Commencer » : il reste le Wi-Fi à donner. Pas après une réparation (la tablette a gardé le
  // Wi-Fi de la maison), ni quand internet est déjà là.
  function attendSuivant(s) { return surBox(s) && s.motif !== 'reparation' && !wifiState().internet; }

  // Internet est arrivé, la famille pas encore : le même écran, que ce soit la page ou Android qui le montre.
  var PLUS_LONG = 'C’est plus long que prévu. Vous pouvez nous écrire depuis l’appli Papote, rubrique Aide.';
  function ecranAttente(box, longtemps) {
    if (box) {
      var famille = screen(longtemps ? 'Nous chargeons encore votre famille…' : 'Nous chargeons votre famille…',
        longtemps ? PLUS_LONG : 'Les photos et les visages arrivent. Cela peut prendre quelques minutes.');
      famille.className += ' welcome-chez';
      return famille;
    }
    if (longtemps) {
      var encore = screen('On prépare encore votre tablette…', PLUS_LONG);
      encore.className += ' welcome-chez';
      return encore;
    }
    return screen('On prépare votre tablette…', 'La tablette retrouve sa famille. Cela peut prendre une minute.');
  }

  // Niveau du réseau mobile dit en un mot (Android : 0 à 4 ; -1 ou absent : inconnu, dit « aucun »).
  function niveauMobile(s) {
    var n = typeof s.signal === 'number' ? s.signal : -1;
    return n >= 3 ? 'bon' : n === 2 ? 'moyen' : n === 1 ? 'faible' : 'aucun';
  }

  // Qualité du Wi-Fi en un mot (Android : 0 à 3), dans la liste et une fois connectée (Tanguy, 29/12). Inconnue : rien.
  var QUALITES = [['Faible', 'faible'], ['Moyen', 'moyen'], ['Bon', 'bon'], ['Très bon', 'bon']];
  function qualite(niveau) { return typeof niveau === 'number' && niveau >= 0 ? QUALITES[Math.min(3, niveau)] : null; }

  // Petite icône de l'étape, au trait, sans fond (Tanguy, 29/12 : le gros carré de couleur « fait cheap »).
  var TRAITS = {
    wifi: '<path d="M2.6 9.2a14 14 0 0 1 18.8 0M5.9 12.9a9 9 0 0 1 12.2 0M9.2 16.5a4.2 4.2 0 0 1 5.6 0"/><circle cx="12" cy="19.6" r=".6" fill="currentColor"/>',
    ok: '<circle cx="12" cy="12" r="10"/><path class="coche" d="M7.4 12.4l3.2 3.2 6-6.6"/>'
  };
  function icone(box, nom) {
    var t = el('span', 'welcome-trait ' + nom);
    t.innerHTML = '<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + TRAITS[nom] + '</svg>';
    box.insertBefore(t, box.querySelector('.welcome-title'));
  }

  // Écran du Wi-Fi ouvert depuis l'accueil (« Pas d'internet » touché) : le seul qui garde des boutons.
  function showWifi() {
    clearInterval(wifiTimer);
    connexionEnCours = false;
    if (!repair) { showSearch(); return; }
    art = '';
    var st = wifiState();
    var connected = st.wifi && st.internet;
    var box = screen('Connexion à internet', connected ? '' : 'Choisissez le Wi-Fi de votre box.');
    box.className += ' welcome-chez';
    icone(box, 'wifi');
    if (connected) {
      box.appendChild(el('p', 'welcome-ok', 'Connectée à « ' + st.wifi + ' »'));
      var q = qualite(st.niveau);
      if (q) box.appendChild(el('p', 'welcome-sub', q[0] + ' signal.'));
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
  var simLogged = false;
  var chercheDit = '';
  function showSearch() {
    art = '';
    clearInterval(wifiTimer);
    if (!chercheDepuis) chercheDepuis = maintenant();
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
        var suite = ecranAttente(false);
        suite.className += ' welcome-prepare';
        suite.appendChild(el('span', 'boot-spin welcome-spin', ''));
      }
      return;
    }
    var long = maintenant() - chercheDepuis >= CHERCHE_MS;
    // Sur box, pareil quand la tablette connaît déjà le Wi-Fi de la maison (déjà donné, ou retour de réparation).
    var box0 = surBox(attenteEnCours);
    var connu = box0 && wifiDonne();
    var attendSim = !s.sim && (s.simAbsente === false || connu || (box0 && attenteEnCours.motif === 'reparation'))
      && maintenant() - chercheDepuis < SIM_ATTENTE_MS;
    var bloquee = !s.sim && !attendSim && !!s.simBloquee;
    var niveau = s.sim ? niveauMobile(s) : attendSim ? 'attend' : bloquee ? 'bloquee' : 'sans carte';
    var cle = (long ? 'long' : 'court') + '|' + niveau;
    if (cle === chercheDit) return;
    chercheDit = cle;
    muet = true;
    if (bloquee) {
      // Bloquée par un code : le kiosque cache la demande d'Android, et sans réseau personne n'est prévenu (31/12 : l'écran
      // demandait « le Wi-Fi de votre box » à quelqu'un qui n'en a pas forcément).
      var sim = screen('Carte SIM à vérifier', 'La tablette ne peut pas se connecter toute seule. Écrivez-nous depuis l’appli Papote, rubrique Aide.');
      sim.className += ' welcome-prepare welcome-chez';
      lienWifi(sim);
      if (!simLogged) {
        simLogged = true;
        try { android().logError('Démarrage : carte SIM bloquée (' + s.simBloquee + ')'); } catch (e) { }
      }
      return;
    }
    if (!s.sim && !attendSim) {
      if (connu) {
        var perdu = screen('Je cherche votre Wi-Fi…', 'Vérifiez que la box est allumée. La tablette se reconnecte toute seule.');
        perdu.className += ' welcome-prepare welcome-chez';
        icone(perdu, 'wifi');
        perdu.appendChild(button('Choisir un autre Wi-Fi', '', openNetworks));
        return;
      }
      if (box0) {
        var chezElle = screen('Le Wi-Fi de votre box', 'Son nom et son mot de passe sont écrits sur l’étiquette, sous la box.');
        chezElle.className += ' welcome-prepare welcome-chez';
        icone(chezElle, 'wifi');
        chezElle.appendChild(button('Choisir mon Wi-Fi', 'primary', openNetworks));
        return;
      }
      // Pas de carte SIM (chez Papote, avant de la poser) : il ne reste que le Wi-Fi, proposé tout de suite. Un Wi-Fi connu qui répond fait passer à la suite tout seul, comme la carte SIM.
      var sans = screen('Connexion à internet', 'Choisissez le Wi-Fi de votre box.');
      sans.className += ' welcome-chez';
      icone(sans, 'wifi');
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
    lienWifi(box);
  }

  function lienWifi(box) {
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
    var ouverte = maintenant();
    // Pas dans la première seconde : le 2e coup d'un double toucher sur « Retour » la refermait aussitôt.
    veil.addEventListener('click', function (e) { if (e.target === veil && maintenant() - ouverte >= 1000) closeNetworks(); }, false);
    var sheet = el('div', 'welcome-sheet');
    sheet.appendChild(el('h2', 'welcome-sheet-title', 'Choisir un réseau'));
    var corps = el('div', 'welcome-sheet-corps');
    var list = el('div', 'welcome-list');
    corps.appendChild(list);
    var rail = el('div', 'welcome-rail');
    var haut = fleche('haut', 'Réseaux du dessus', 'M5 15.5l7-7 7 7');
    var bas = fleche('bas', 'Réseaux du dessous', 'M5 8.5l7 7 7-7');
    rail.appendChild(haut);
    rail.appendChild(bas);
    corps.appendChild(rail);
    sheet.appendChild(corps);
    var row = el('div', 'welcome-sheet-actions');
    var pages = { rail: rail, haut: haut, bas: bas, actions: row };
    row.appendChild(button('Actualiser', '', function () { fillNetworks(list, pages); }));
    row.appendChild(button('Fermer', 'no', closeNetworks));
    sheet.appendChild(row);
    veil.appendChild(sheet);
    root.appendChild(veil);
    fillNetworks(list, pages);
  }

  // De la couleur à l'accueil crème sans coupure : le fond s'efface tout seul, il ne prend aucun toucher.
  function partirEnFondu() {
    var fond = el('div', 'welcome-depart');
    document.body.appendChild(fond);
    setTimeout(function () { if (fond.parentNode) fond.parentNode.removeChild(fond); }, 500);
  }

  function closeNetworks() {
    var old = root && root.querySelector('.welcome-modal');
    if (old) old.parentNode.removeChild(old);
  }

  // Deux flèches, haut et bas (Tanguy, 29/12 ; avant : « Voir d'autres réseaux » et « Revenir aux premiers »).
  // Au bout de la liste, la flèche reste à sa place, pâle.
  function fleche(sens, dit, trait) {
    var b = button('', 'page page-' + sens);
    b.setAttribute('aria-label', dit);
    b.innerHTML = '<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" d="' + trait + '"/></svg>';
    return b;
  }

  // Jamais de défilement au doigt (Tanguy, 24/12) : quatre réseaux par page. Pas de « Suivant » ni de « 1 sur 4 » ici :
  // on croirait l'étape suivante de l'installation.
  // Android les donne déjà triés, le signal le plus fort en premier (Wifi.java).
  var PAR_PAGE = 4;
  function fillNetworks(list, pages) {
    list.innerHTML = '';
    pages.rail.hidden = true;
    // Pas de bouton pendant la recherche (2,5 s) : ils arrivent en fondu avec la liste. Toucher à côté ferme toujours.
    var actions = pages.actions;
    actions.className = 'welcome-sheet-actions attend';
    list.appendChild(el('p', 'welcome-sub welcome-cherche', 'Recherche des réseaux…'));
    list.appendChild(el('span', 'boot-spin welcome-spin', ''));
    setTimeout(function () {
      var nets = [];
      try { nets = JSON.parse(android().wifiScan()); } catch (e) { nets = []; }
      actions.className = 'welcome-sheet-actions arrive';
      list.className = 'welcome-list arrive';
      setTimeout(function () { list.className = 'welcome-list'; }, 400); // les pages suivantes viennent sans fondu
      if (!nets.length) {
        list.innerHTML = '';
        list.appendChild(el('p', 'welcome-sub', 'Aucun réseau trouvé. Rapprochez la tablette de la box, puis touchez « Actualiser ».'));
        return;
      }
      showNetworks(list, pages, nets, 0);
    }, 2500);
  }

  function showNetworks(list, pages, nets, page) {
    var connecte = wifiState().wifi;
    list.innerHTML = '';
    nets.slice(page * PAR_PAGE, (page + 1) * PAR_PAGE).forEach(function (n) {
      var b = button('', 'network', function () { closeNetworks(); askPassword(n); });
      b.appendChild(wifiIcon(n.level, n.secure));
      b.appendChild(el('span', 'network-name', n.ssid));
      if (n.ssid === connecte) b.appendChild(el('span', 'network-state', 'Connecté'));
      var q = qualite(n.level);
      if (q) b.appendChild(el('span', 'wifi-qualite ' + q[1], q[0]));
      list.appendChild(b);
    });
    pages.rail.hidden = nets.length <= PAR_PAGE;
    pages.haut.disabled = page === 0;
    pages.bas.disabled = (page + 1) * PAR_PAGE >= nets.length;
    pages.haut.onclick = function () { showNetworks(list, pages, nets, page - 1); };
    pages.bas.onclick = function () { showNetworks(list, pages, nets, page + 1); };
  }

  // Part de l'écran couverte par le clavier, en % (MainActivity) : le mot de passe se recentre dans le reste.
  function clavier(pourCent) {
    var box = root && root.querySelector('.welcome-mdp');
    if (box) box.style.paddingBottom = pourCent + 'vh';
  }

  // « Retour » : la liste des réseaux (Tanguy, 29/12 ; avant : « Choisir un autre réseau »).
  function retour() { return button('Retour', 'retour', function () { showWifi(); openNetworks(); }); }

  function askPassword(net, dejaTape) {
    connexionEnCours = false;
    clearInterval(wifiTimer); // mot de passe en cours : la carte SIM ne coupe pas la saisie
    chosen = net;
    if (!net.secure) { connect(''); return; }
    var box = screen('«\u00a0' + net.ssid + '\u00a0»', 'Tapez le mot de passe du Wi-Fi. Il est souvent écrit sous la box.');
    // Le clavier d'Android couvre la moitié basse de l'écran (Papote est en plein écran, la page ne rétrécit pas) : le
    // champ et « Se connecter » côte à côte, dans le même cadre, centrés dans ce qui reste, et la touche « Entrée » du clavier vaut « Se connecter » (29/12).
    box.className += ' welcome-chez welcome-mdp';
    var ligne = el('div', 'welcome-mdp-ligne');
    var input = el('input', 'welcome-input');
    input.type = 'text';
    input.setAttribute('aria-label', 'Mot de passe du Wi-Fi');
    input.autocomplete = 'off';
    input.autocapitalize = 'off';
    input.spellcheck = false;
    input.value = dejaTape || ''; // « Réessayer » : on corrige une lettre, on ne retape pas tout
    input.setAttribute('enterkeyhint', 'go');
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.keyCode === 13) { e.preventDefault(); envoyer(); }
    }, false);
    // Une clé Wi-Fi a toujours 8 caractères au moins : Android refuse les plus courtes sans rien dire, et l'écran
    // attendait 30 s avant « La connexion n'a pas marché ».
    var court = el('p', 'welcome-error', '');
    function envoyer() {
      if (input.value.length < 8) {
        court.textContent = 'Le mot de passe a au moins 8 caractères.';
        input.focus();
        return;
      }
      input.blur(); // le clavier se ferme
      connect(input.value);
    }
    ligne.appendChild(input);
    ligne.appendChild(button('Se connecter', 'primary', envoyer));
    box.appendChild(ligne);
    box.appendChild(court);
    box.querySelector('.welcome-head').appendChild(retour());
    clavier(50); // Android dit ensuite la vraie hauteur
    setTimeout(function () { input.focus(); }, 300);
  }

  function connect(password) {
    var box = screen('Connexion…', 'La tablette se connecte à «\u00a0' + chosen.ssid + '\u00a0».');
    box.className += ' welcome-prepare welcome-chez';
    box.appendChild(el('span', 'boot-spin welcome-spin', ''));
    var impossible = android().wifiConnect(chosen.ssid, password) === false; // Android refuse ce réseau : dit tout de suite
    connexionEnCours = true;
    essaye = chosen.ssid;
    retenu = null;
    var tries = 0;
    var rate = false;
    clearInterval(wifiTimer);
    wifiTimer = setInterval(function () {
      var st = wifiState();
      tries++;
      if (st.wifi === chosen.ssid && st.internet) {
        if (!repair) noterWifi(true);
        clearInterval(wifiTimer);
        // Un écran à lui, même quand une box lente a fini par marcher après le message d'échec.
        var force = typeof st.niveau === 'number' && st.niveau >= 0 ? st.niveau : chosen.level;
        var q = qualite(force);
        box = screen('C’est connecté\u00a0!', '«\u00a0' + chosen.ssid + '\u00a0»' + (q ? ', signal ' + q[0].toLowerCase() + '.' : ''));
        box.className += ' welcome-prepare welcome-chez welcome-reussi';
        icone(box, 'ok');
        if (force === 0) box.appendChild(el('p', 'welcome-sub welcome-suite', 'Rapprochez la tablette de la box\u00a0: les appels seront plus nets.'));
        setTimeout(function () {
          var suite = repair ? null : attenteEnCours;
          var arrive = retenu;
          connexionEnCours = false;
          retenu = null;
          if (root.hasAttribute('hidden')) return; // déjà sur l'accueil
          finishWifi();
          if (arrive) { window.PapoteBienvenue.show(arrive); return; }
          // Sans attendre la réponse d'Android, qui peut prendre plusieurs secondes sur une box lente.
          if (suite && attenteEnCours === suite) showWaiting(suite);
        }, force === 0 ? 6000 : 3000); // le temps de lire
      } else if ((impossible || tries > 20 || st.refus === chosen.ssid) && !rate) {
        rate = true;
        connexionEnCours = false;
        // Internet est arrivé autrement (carte SIM) pendant l'essai : on continue avec lui.
        if (retenu) { var autre = retenu; retenu = null; window.PapoteBienvenue.show(autre); return; }
        // Reliée à la box mais sans internet : le mot de passe est bon, c'est la box (25/12). L'écran attend et passe
        // à la suite tout seul dès qu'internet revient.
        var boxSansInternet = st.wifi === chosen.ssid && st.refus !== chosen.ssid;
        box = screen('«\u00a0' + chosen.ssid + '\u00a0»', ''); // plus « Connexion… » au-dessus du refus
        box.className += ' welcome-chez';
        if (boxSansInternet && chosen.secure && !repair) noterWifi(true);
        var ouvert = boxSansInternet && !chosen.secure; // Wi-Fi d'un établissement : une page à accepter, impossible ici
        box.appendChild(el('p', 'welcome-error', ouvert ? 'Ce Wi-Fi ne donne pas internet.' : boxSansInternet ? 'La box n\'a pas internet.'
          : st.refus === chosen.ssid ? 'Ce n\'est pas le bon mot de passe.' : 'La connexion n\'a pas marché.'));
        box.appendChild(el('p', 'welcome-sub welcome-suite', ouvert
          ? 'Il demande peut-être d’accepter une page, et la tablette ne peut pas le faire. Choisissez un autre Wi-Fi.' : boxSansInternet
          ? 'Le mot de passe est bon. Éteignez la box, rallumez-la, puis attendez quelques minutes.'
          : !chosen.secure ? 'Rapprochez la tablette de la box, puis réessayez.'
          : /\s/.test(password) ? 'Essayez sans les espaces.' // l'étiquette écrit souvent la clé par groupes
          : st.refus === chosen.ssid ? 'Majuscules et minuscules comptent.' : 'Vérifiez le mot de passe.'));
        if (!boxSansInternet) box.appendChild(button('Réessayer', 'primary', function () { askPassword(chosen, password); }));
        box.appendChild(retour());
      }
    }, 1500);
  }

  // ---------- Wifi plus tard : bouton « Wifi » de l'accueil quand internet manque ----------

  var repair = false;
  // Mot de passe envoyé, réponse attendue : « C'est connecté ! » ferme l'écran lui-même (29/12 : l'accueil revenait
  // avant qu'on l'ait vu).
  var connexionEnCours = false;
  // Ce qu'Android a dit entre-temps (internet est là) : montré après « C'est connecté ! », qui était sauté (31/12).
  var retenu = null;

  function finishWifi() {
    if (repair) closeRepair();
    else android().wifiDone();
  }

  function closeRepair() {
    repair = false;
    if (window.Papote && window.Papote.connexionFermee) window.Papote.connexionFermee(); // un rappel attend peut-être
    connexionEnCours = false;
    clearInterval(wifiTimer);
    clearInterval(repairWatch);
    if (root) {
      partirEnFondu();
      root.setAttribute('hidden', '');
    }
    current = '';
  }

  // Internet revenu tout seul (la box redémarrait plus lentement que la tablette, après une coupure de
  // courant) : l'écran du wifi se referme, Mamie n'a rien à toucher.
  var repairWatch = null;
  // Ouvert puis laissé là : l'accueil (SOS, « Appeler ») revient au bout de 3 minutes sans toucher (relecture du 30/12 :
  // il restait des heures, tant qu'internet manquait). Pas au premier démarrage sans famille : l'accueil serait vide.
  var REPAIR_MS = 3 * 60000;
  var repairTouche = 0;
  function noteTouche() { repairTouche = maintenant(); }
  document.addEventListener('touchstart', noteTouche, true);
  document.addEventListener('input', noteTouche, true);

  function openRepair(premierDemarrage) {
    // Déjà ouvert (réglage du wifi, ou installation en cours) : on ne touche à rien, la saisie en cours reste.
    if (repair || (root && !root.hasAttribute('hidden') && current)) return;
    ensureRoot();
    repair = true;
    noteTouche();
    current = 'repair';
    root.removeAttribute('hidden');
    clearInterval(repairWatch);
    repairWatch = setInterval(function () {
      if (!repair || connexionEnCours) return;
      if (wifiState().internet || (!premierDemarrage && maintenant() - repairTouche >= REPAIR_MS)) closeRepair();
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
  // Pas reliée au bout d'une minute : « Aucune famille trouvée », et c'est noté dans le journal pour Papote. Reliée
  // pendant ce temps, elle s'ouvre toute seule (le serveur la réveille).

  var ATTENTE_MS = 60000;
  var pairSince = 0;
  var pairTimer = null;
  var pairLogged = false;

  // Rallumée chez le client, internet là, mais le serveur ne la dit pas arrivée : l'écran ne promet plus « une minute ».
  var ARRIVEE_MS = 5 * 60000;
  var arriveeSince = 0;
  var arriveeLogged = false;

  var attenteEnCours = null;
  // Tablette sur box : Android ne se dit « hors ligne » qu'après un premier essai raté ; « Commencer » touché avant, on
  // va quand même droit au Wi-Fi.
  function sansReseau(s) { return !!(s.sansInternet || s.error || (surBox(s) && !aInternet(wifiState()))); }
  function showWaiting(s) {
    preloadFaceDetector();
    art = '';
    clearTimeout(pairTimer);
    // Pas de code écrit faute d'internet : c'est le même écran que la recherche du réseau (un seul écran « sans
    // réseau » avant l'accueil, Tanguy 09/12). Internet revenu : Android est réveillé et l'attente reprend.
    var horsLigne = sansReseau(s);
    // Box lente, connectée après « La connexion n'a pas marché » : donné quand même (1/01).
    var st = wifiState();
    if (essaye && st.internet && st.wifi === essaye && surBox(s)) noterWifi(true);
    attenteEnCours = horsLigne ? s : null;
    if (horsLigne) pairSince = 0; // la minute compte à partir d'internet
    if (!aInternet(wifiState())) arriveeSince = 0;
    else chercheDepuis = 0; // une coupure plus tard repart de « Je cherche le réseau… »
    if (horsLigne && !aInternet(wifiState())) { showSearch(); return; }
    // Internet là mais Android n'a pas encore pu écrire : on surveille, pour revenir à la recherche s'il repart.
    if (horsLigne) {
      clearInterval(wifiTimer);
      wifiTimer = setInterval(function () { if (!aInternet(wifiState())) showWaiting(s); }, 3000);
    }
    muet = true;
    // Code écrit, la famille ne l'a pas encore pris : au bout d'une minute, on le dit.
    var attendFamille = s.step === 'pair' && !horsLigne;
    if (attendFamille && !pairSince) pairSince = maintenant();
    var longtemps = attendFamille && maintenant() - pairSince >= ATTENTE_MS;
    if (longtemps) { showSansFamille(); return; }
    // Aussi quand internet est là mais que le serveur de Papote ne répond pas : « une minute » durait sans fin (1/01).
    var attendArrivee = s.step === 'voyage';
    if (attendArrivee && !arriveeSince) arriveeSince = maintenant();
    var tarde = attendArrivee && maintenant() - arriveeSince >= ARRIVEE_MS;
    var box = ecranAttente(surBox(s), tarde);
    box.className += ' welcome-prepare';
    box.appendChild(el('span', 'boot-spin welcome-spin', ''));
    if (tarde && !arriveeLogged) {
      arriveeLogged = true;
      try { android().logError(horsLigne ? 'Arrivée : internet est là, mais le serveur de Papote ne répond pas depuis 5 min'
        : 'Arrivée : internet est là, mais la tablette n’est pas dite arrivée après 5 min'); } catch (e) { }
    }
    if (attendArrivee && !tarde) {
      var ici = current;
      pairTimer = setTimeout(function () { if (current === ici) showWaiting(s); }, ARRIVEE_MS - (maintenant() - arriveeSince) + 100);
    }
    if (attendFamille) {
      derniereAttente = s;
      var cle = current;
      pairTimer = setTimeout(function () { if (current === cle) showWaiting(s); }, ATTENTE_MS - (maintenant() - pairSince) + 100);
    }
  }

  var derniereAttente = null;
  function showSansFamille() {
    var box = screen('Aucune famille trouvée', 'Cette tablette n’est pas encore reliée à une famille. Dès qu’elle le sera, elle s’ouvrira toute seule.');
    box.className += ' welcome-prepare welcome-chez';
    var choix = el('div', 'welcome-choix');
    choix.appendChild(button('Recommencer', 'primary', function () { try { android().chercherFamille(); } catch (e) { } recommencer(); }));
    choix.appendChild(button('Éteindre', '', function () { try { android().eteindreEcran(); } catch (e) { } }));
    box.appendChild(choix);
    if (!pairLogged) {
      pairLogged = true;
      // Gardé dans le journal de la tablette : il part vers Papote.
      try { android().logError('Installation : tablette pas reliée à une famille après 1 min'); } catch (e) { }
    }
  }

  function recommencer() {
    if (current !== 'attente|0|pair' || !derniereAttente) return;
    pairSince = 0;
    showWaiting(derniereAttente);
  }

  // Écran éteint (Repos.java) : comment la rallumer, puis la page au noir. Android l'annonce, et le retire au réveil.
  var reposTimer = null;
  function repos(p) {
    var vu = document.getElementById('repos');
    clearTimeout(reposTimer);
    if (vu) vu.parentNode.removeChild(vu);
    if (!p || !p.on) { if (vu) recommencer(); return; }
    var fond = el('div', 'welcome repos');
    fond.id = 'repos';
    var carte = el('div', 'welcome-card welcome-entre');
    var box = el('div', 'welcome-box welcome-prepare');
    box.appendChild(el('h1', 'welcome-title', 'L’écran s’éteint'));
    box.appendChild(el('p', 'welcome-sub', 'Pour le rallumer, appuyez sur le bouton marche/arrêt, sur le côté.'));
    carte.appendChild(box);
    fond.appendChild(carte);
    document.body.appendChild(fond);
    reposTimer = setTimeout(function () { fond.className += ' repos-noir'; }, 4000);
  }

  // ---------- Chez Papote (Tanguy, 23/12) ----------
  // Reliée à sa famille, pas encore partie : cet écran n'est jamais vu chez le client (Android ne l'envoie que le jour
  // de l'atelier, ChezPapote.java).
  function showAtelier(s) {
    art = '';
    oublierWifi(); // la prochaine arrivée repart sans Wi-Fi
    var nom = String(s.nom || '').trim();
    if (nom === 'Votre proche') nom = '';
    var titre = s.motif === 'reparation' ? 'En réparation' : nom ? 'Prête pour ' + nom : 'Prête à partir';
    var box = screen(titre, (s.motif === 'reparation' && nom ? 'Tablette ' + deOuD(nom) + nom + '. ' : '')
      + (s.ref ? s.ref + ', chez' : 'Chez') + ' Papote. Rien ne sonne et rien ne s’affiche avant son arrivée.');
    muet = true;
    box.appendChild(button('Éteindre pour le colis', 'primary', function () { if (window.Papote && window.Papote.eteindreColis) window.Papote.eteindreColis(); }));
  }
  function deOuD(nom) { return /^[aeiouyhàâäéèêëîïôöùûü]/i.test(nom) ? 'd’' : 'de '; }

  // ---------- 3. « Bonjour » ----------
  // Une fois, quand la tablette vient d'entrer dans sa famille (Sync : « bonjourADire ») : le prénom en bleu, les
  // visages de la famille, sans voix. Rien à toucher : 6 s, puis l'accueil (toucher l'écran y
  // va tout de suite). Tablette sur box (info.attend) : « Commencer », et rien ne passe tout seul tant qu'internet manque
  // (Tanguy, 23/12). Sans prénom : « Bienvenue sur Papote ». Sans proche : pas de rond vide.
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
    var titre = el('h1', 'bonjour-titre' + (nom.length > 16 ? ' long' : ''));
    if (nom) {
      titre.appendChild(document.createTextNode('Bonjour '));
      // Un prénom à tiret ne se coupe pas en deux (« Maximilienne- / Alexandrine »).
      var gras = titre.appendChild(el('b', ''));
      nom.split(/\s+/).forEach(function (mot, i) {
        if (i) gras.appendChild(document.createTextNode(' '));
        gras.appendChild(el('span', mot.length <= 26 ? 'entier' : '', mot));
      });
    } else {
      titre.textContent = 'Bienvenue sur Papote';
    }
    page.appendChild(titre);
    var sous = page.appendChild(el('p', 'bonjour-sub', ''));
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
    var suivant = button('Commencer', 'primary bonjour-suivant', function () { terminer(); });
    root.appendChild(page);
    var fini = false;
    var debut = maintenant();
    var attend = null;
    // Relu chaque demi-seconde : au démarrage, Android met un moment à savoir s'il y a une carte SIM, et le Wi-Fi
    // peut se connecter tout seul.
    function regarde() {
      var a = !!(info.attend && info.attend());
      if (a !== attend) {
        attend = a;
        if (a) page.appendChild(suivant);
        else if (suivant.parentNode) page.removeChild(suivant);
        page.className = page.className.replace(' sur-box', '') + (a ? ' sur-box' : '');
        sous.textContent = a ? 'Votre famille vous attend. Il reste à relier la tablette à votre box.'
          : 'Votre famille vous souhaite la bienvenue.';
      }
      if (!a && maintenant() - debut >= BONJOUR_MS) { terminer(); return; }
      bonjourTimer = setTimeout(regarde, a ? 500 : Math.min(500, BONJOUR_MS - (maintenant() - debut)));
    }
    function terminer() {
      if (fini) return;
      fini = true;
      clearTimeout(bonjourTimer);
      if (info.brancher && !branchee()) { showBrancher(attend ? BRANCHER_BOX_MS : BRANCHER_MS, suite); return; }
      suite();
    }
    function suite() {
      if (current === 'bonjour') current = '';
      try { fin(); } catch (e) { }
    }
    // Toucher l'écran : l'accueil tout de suite (pas avant 1 s : un doigt posé à l'arrivée ne l'efface pas).
    setTimeout(function () { page.addEventListener('click', function () { if (!attend) terminer(); }, false); }, 1000);
    regarde();
    // Rien de dit à voix haute (Tanguy, 23/12 : au premier allumage, une voix « fait plus peur qu'autre chose ») :
    // le prénom en bleu, les visages et l'arrivée en fondu suffisent.
  }

  // ---------- « Branchez la tablette » ----------
  // Avant le Wi-Fi, pour que rien ne s'arrête faute de batterie (Tanguy, 29/12). Branchée : la suite vient toute seule.
  // Jamais bloquant : « Continuer sans brancher », et au bout d'un moment sans personne la suite vient quand même ; avec
  // une carte SIM, vite, parce que SOS et les appels attendent derrière. Android ne sait pas si elle est sur son support.
  var BRANCHER_BOX_MS = 10 * 60000;
  var BRANCHER_MS = 2 * 60000;
  var PRISE = '<svg viewBox="0 0 240 158" width="100%" height="100%" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">' +
    '<rect x="24" y="14" width="150" height="98" rx="12" fill="#fff"/><path d="M58 112l-10 18h102l-10-18" fill="#fff"/>' +
    '<path d="M99 75s-19-11-19-24a10 10 0 0 1 19-5 10 10 0 0 1 19 5c0 13-19 24-19 24z" fill="currentColor" stroke="none"/>' +
    '<path d="M174 78h14c16 0 26 8 26 24v14"/><path d="M200 116h28v10a14 14 0 0 1-28 0zM207 140v9M221 140v9"/></svg>';

  function branchee() {
    try { return android().isCharging() !== false; } catch (e) { return true; }
  }

  function showBrancher(auPlus, suite) {
    art = '';
    var box = screen('Branchez la tablette', 'Posez-la sur son support, puis branchez le câble.');
    box.className += ' welcome-prepare welcome-chez a-brancher';
    var dessin = el('span', 'welcome-prise');
    dessin.innerHTML = PRISE;
    box.insertBefore(dessin, box.querySelector('.welcome-title'));
    var debut = maintenant();
    var fini = false;
    function finir() {
      if (fini) return;
      fini = true;
      clearTimeout(bonjourTimer);
      suite();
    }
    var lien = el('button', 'welcome-lien', 'Continuer sans brancher');
    // Pas avant 1 s : un doigt posé sur « Commencer » deux fois de suite ne saute pas l'étape.
    lien.addEventListener('click', function () { if (maintenant() - debut >= 1000) finir(); }, false);
    box.appendChild(lien);
    (function regarde() {
      if (branchee() || maintenant() - debut >= auPlus) { finir(); return; }
      bonjourTimer = setTimeout(regarde, 500);
    })();
  }

  window.PapoteBienvenue = {
    show: function (s) {
      ensureRoot();
      root.removeAttribute('hidden');
      // L'attente de la famille ne dépend que de « internet ou pas » : un nouveau code (toutes les 15 min)
      // ne redessine pas l'écran.
      // « confirm » (ancien parcours, plus jamais écrit) : le même écran d'attente, plus de « C'est bien vous ? ».
      var attente = s.step === 'pair' || s.step === 'prepare' || s.step === 'confirm' || s.step === 'voyage';
      var key = attente ? 'attente|' + (sansReseau(s) ? 1 : 0) + '|' + (s.step === 'pair' ? 'pair' : 'prepare') : s.step === 'atelier' ? 'atelier|' + s.nom + '|' + s.ref + '|' + s.motif : s.step;
      if (key === current) return; // déjà affiché (et la saisie en cours n'est pas effacée)
      if (attente && connexionEnCours && !repair) { retenu = s; return; }
      current = key;
      clearInterval(wifiTimer);
      // « start », « name » : anciens écrans (Bienvenue, prénom), plus jamais envoyés : la recherche du réseau.
      if (!attente) attenteEnCours = null;
      if (s.step === 'wifi' || s.step === 'start' || s.step === 'name') showWifi();
      else if (attente) showWaiting(s);
      else if (s.step === 'atelier') showAtelier(s);
    },
    repos: repos,
    clavier: clavier,
    openWifi: openRepair,
    wifiOuvert: function () { return repair; },
    bonjour: showBonjour,
    attendSuivant: attendSuivant,
    oublierWifi: oublierWifi,
    hide: function () {
      if (repair) return; // le réglage du wifi en cours reste affiché
      if (!root) return;
      if (!root.hasAttribute('hidden')) partirEnFondu();
      root.setAttribute('hidden', '');
      current = '';
      pairSince = arriveeSince = 0;
      attenteEnCours = null;
      connexionEnCours = false;
      retenu = null;
      clearInterval(wifiTimer);
      clearTimeout(pairTimer);
      clearTimeout(bonjourTimer);
    }
  };
})();
