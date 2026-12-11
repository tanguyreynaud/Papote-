/*
 * Appui long = appui normal, partout sur la tablette (Tanguy, 11/12 : sur la vraie tablette, un doigt
 * qui reste posé ne faisait rien, alors que c'est le geste de beaucoup de personnes âgées).
 *
 * Pourquoi : le navigateur d'Android ne donne un « clic » que pour un toucher bref et immobile. Un doigt
 * resté posé plus d'une demi-seconde est pris pour un « appui long » (menu, sélection), un doigt qui
 * glisse de quelques millimètres pour un début de défilement : dans les deux cas, pas de clic, et tous
 * les boutons de la page n'écoutent que le clic.
 *
 * Ce que fait ce fichier : il décide lui-même, au lever du doigt. Le doigt a bougé de moins de
 * TOLERANCE px depuis qu'il s'est posé, quelle que soit la durée : c'est un appui, la page reçoit un
 * clic, un seul (le clic du navigateur est retiré pour ne jamais compter deux fois). Au-delà, c'est un
 * glissement (diaporama, mots mêlés) : pas de clic, comme avant.
 *
 * Laissés au navigateur : les champs de saisie (clavier), une liste qui défile sous le doigt, la souris.
 * JavaScript ES5 (navigateur d'Android 4.4). Chargé avant les autres scripts de la page.
 */
(function () {
  'use strict';

  var TOLERANCE = 30;      // px : en dessous, le doigt « n'a pas bougé »
  var ANTI_DOUBLE_MS = 700; // un clic du navigateur arrivé quand même après le nôtre est retiré

  var appui = null;        // le doigt posé : { id, x, y, cible, debut (événement) }
  var dernier = -1e9;      // heure (de l'événement) du dernier clic donné par ce fichier

  // Ni menu, ni sélection, ni image qu'on emporte pendant un appui long.
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('selectstart', function (e) { if (!saisie(e.target)) e.preventDefault(); });
  document.addEventListener('dragstart', function (e) { e.preventDefault(); });

  function element(n) { return n && n.nodeType !== 1 ? n.parentNode : n; }

  function saisie(n) {
    for (n = element(n); n && n.nodeType === 1; n = n.parentNode) {
      var nom = n.nodeName;
      if (nom === 'INPUT' || nom === 'TEXTAREA' || nom === 'SELECT' || n.isContentEditable) return true;
    }
    return false;
  }

  function parents(a, b) { return !!a && !!b && (a === b || a.contains(b) || b.contains(a)); }

  function doigt(liste, id) {
    for (var i = 0; liste && i < liste.length; i++) if (liste[i].identifier === id) return liste[i];
    return null;
  }

  function poser(e) {
    var t = e.changedTouches && e.changedTouches[0];
    if (!t) return;
    // Un deuxième doigt (ou la paume) posé pendant l'appui ne change rien : seul le premier compte.
    if (appui && doigt(e.touches, appui.id)) return;
    appui = { id: t.identifier, x: t.clientX, y: t.clientY, cible: element(e.target), debut: e, loin: false, defile: false };
  }

  function bouger(e) {
    var t = appui && doigt(e.changedTouches, appui.id);
    if (t && (Math.abs(t.clientX - appui.x) > TOLERANCE || Math.abs(t.clientY - appui.y) > TOLERANCE)) appui.loin = true;
  }

  function lever(e) {
    var a = appui;
    var t = a && doigt(e.changedTouches, a.id);
    if (!t) return;
    appui = null;
    // Glissement, liste qui a défilé sous le doigt, toucher déjà pris par la page (écran de nuit),
    // champ de saisie : rien de plus que ce que fait le navigateur.
    if (a.loin || Math.abs(t.clientX - a.x) > TOLERANCE || Math.abs(t.clientY - a.y) > TOLERANCE) return;
    if (a.defile || e.defaultPrevented || a.debut.defaultPrevented) return;
    var cible = a.cible;
    if (!cible || saisie(cible)) return;
    // À partir d'ici, c'est ce fichier qui décide : le navigateur ne donnera pas son propre clic (un seul, le
    // nôtre). Lever « non annulable » : le doigt a un peu glissé, le navigateur a déjà renoncé à son clic.
    if (e.cancelable) e.preventDefault();
    // Ce qui est sous le doigt au lever ; s'il a glissé juste à côté du bouton, ce qui est là où il s'est posé.
    // Autre chose est venu par-dessus pendant l'appui (un message qui arrive) : pas de clic à travers.
    var dessous = document.elementFromPoint(t.clientX, t.clientY);
    if (!parents(cible, dessous)) dessous = document.elementFromPoint(a.x, a.y);
    if (!parents(cible, dessous) || !document.documentElement.contains(cible)) return;
    dernier = e.timeStamp;
    var clic;
    try {
      clic = new MouseEvent('click', { bubbles: true, cancelable: true, view: window, detail: 1,
        screenX: t.screenX, screenY: t.screenY, clientX: t.clientX, clientY: t.clientY });
    } catch (err) { // Android 4.4
      clic = document.createEvent('MouseEvents');
      clic.initMouseEvent('click', true, true, window, 1, t.screenX, t.screenY, t.clientX, t.clientY,
        false, false, false, false, 0, null);
    }
    cible.dispatchEvent(clic);
  }

  function tactile(e) {
    if (e.pointerType) return e.pointerType === 'touch';
    if (e.sourceCapabilities) return !!e.sourceCapabilities.firesTouchEvents;
    return true;
  }

  // Ceinture et bretelles : un clic du navigateur arrivé quand même juste après le nôtre ne compte pas.
  function antiDouble(e) {
    if (!e.isTrusted || !tactile(e)) return;
    if (e.timeStamp - dernier > ANTI_DOUBLE_MS || e.timeStamp < dernier) return;
    e.stopPropagation();
    e.preventDefault();
  }

  // En capture sur la fenêtre pour poser et bouger (avant toute la page) ; le lever en dernier, sur la
  // fenêtre après la page, pour que les gestes de la page (glisser du diaporama, des mots mêlés) passent d'abord.
  window.addEventListener('touchstart', poser, true);
  window.addEventListener('touchmove', bouger, true);
  window.addEventListener('touchend', lever, false);
  window.addEventListener('touchcancel', function () { appui = null; }, true);
  window.addEventListener('scroll', function () { if (appui) appui.defile = true; }, true);
  window.addEventListener('click', antiDouble, true);
})();
