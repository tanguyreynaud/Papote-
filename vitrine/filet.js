// Tout toucher a un effet, échec compris (Tanguy, 04/12). Chaque bouton du site a déjà son message d'échec ; ce filet
// couvre ce que personne n'a prévu : une erreur de nos propres pages survenue juste après un toucher sur un bouton
// (avant : le bouton ne faisait rien, sans un mot). Un petit message calme en bas de l'écran, sans détail technique.
// Ne dit rien pour une erreur venue d'ailleurs (carte des points relais, paiement) ni sans toucher récent.
(function () {
  var touche = 0;
  var dit = 0;
  function noter(e) {
    var c = e.target && e.target.closest ? e.target.closest('button, input[type=submit], a.btn, a.primary, a.secondary, [role=button]') : null;
    if (c || e.type === 'submit') touche = Date.now();
  }
  document.addEventListener('click', noter, true);
  document.addEventListener('submit', noter, true);
  function dire() {
    var t = Date.now();
    if (t - touche > 15000 || t - dit < 10000 || !document.body) return;
    dit = t;
    var m = document.createElement('div');
    m.className = 'filet-mot';
    m.setAttribute('role', 'status');
    m.textContent = 'Ça n’a pas marché. Réessayez dans un instant.';
    m.style.cssText = 'position:fixed;left:16px;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:2147483000;'
      + 'margin:0 auto;max-width:420px;padding:14px 18px;border-radius:14px;background:#312e81;color:#fff;'
      + 'font:600 16px/1.4 system-ui,sans-serif;text-align:center;box-shadow:0 8px 24px rgba(0,0,0,.18);'
      + 'opacity:0;transition:opacity .25s ease';
    document.body.appendChild(m);
    requestAnimationFrame(function () { m.style.opacity = '1'; });
    setTimeout(function () { m.style.opacity = '0'; setTimeout(function () { m.remove(); }, 300); }, 7000);
  }
  var deNous = function (texte) { return String(texte || '').indexOf(location.origin) >= 0; };
  addEventListener('error', function (e) { if (e.message && deNous(e.filename)) dire(); });
  addEventListener('unhandledrejection', function (e) {
    var r = e.reason;
    if (!r || r.name === 'AbortError' || !deNous(r.stack)) return;
    dire();
  });
})();

// Jamais de clavier qui s'ouvre tout seul (Tanguy, 07/12 : « on n'ouvre rien directement, s'il veut écrire il clique
// sur l'endroit qu'il a envie ; pareil sur le site vitrine, l'admin, le chat »). Sur un écran tactile, aucune page du
// site ne donne plus la main d'office à un champ à remplir (message d'erreur, adresse corrigée, formulaire qui
// s'ouvre) : le clavier ne vient que sous le doigt de la personne. Une règle pour toutes les pages qui chargent ce
// fichier, même pour un code écrit plus tard. Clavier déjà ouvert (on écrit dans un champ) : passer au champ suivant
// reste permis. Ordinateur : rien ne change.
(function () {
  if (!window.matchMedia || !window.HTMLElement) return;
  var CHAMP = 'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=button]):not([type=submit]), textarea, [contenteditable=""], [contenteditable="true"]';
  function tactile() { return matchMedia('(hover: none) and (pointer: coarse)').matches; }
  function champ(el) { return !!(el && el.matches && el.matches(CHAMP)); }
  function garder(proto, nom) {
    var natif = proto && proto[nom];
    if (!natif) return;
    proto[nom] = function () {
      if (tactile() && champ(this) && !this.readOnly && !champ(document.activeElement)) {
        // Le champ est quand même montré (message d'erreur dessous), sans clavier.
        var o = arguments[0];
        if (!(o && o.preventScroll) && this.getClientRects().length) {
          var r = this.getBoundingClientRect();
          if (r.top < 0 || r.bottom > window.innerHeight) this.scrollIntoView({ block: 'center' });
        }
        return undefined;
      }
      return natif.apply(this, arguments);
    };
  }
  garder(HTMLElement.prototype, 'focus');
  garder(window.HTMLInputElement && HTMLInputElement.prototype, 'select');
  garder(window.HTMLTextAreaElement && HTMLTextAreaElement.prototype, 'select');
}());

// « ← Retour » du site ramène là où l'on était (Tanguy, 07/12 : « quand on fait annuler ça renvoie vraiment pas au bon
// endroit »). Venu d'une page du site : le Retour du navigateur, qui rend la page d'avant à la hauteur où on l'avait
// laissée (avant : l'accueil repartait tout en haut, loin de « Commander »). Page ouverte dans un nouvel onglet (CGV
// depuis la commande) : l'onglet se ferme et l'on retrouve sa commande. Sinon (lien reçu, moteur de recherche) :
// l'accueil. Pour tout lien marqué data-retour ; son href reste la sortie de secours.
(function () {
  // Les « ← Retour » écrits à l'ancienne (javascript:history.back()) des CGV, mentions et confidentialité suivent la
  // même règle, sans toucher à ces pages (le PDF des CGV est tiré de leur texte).
  function marquer() {
    Array.prototype.forEach.call(document.querySelectorAll('a[href^="javascript:history"]'), function (a) {
      a.setAttribute('data-retour', '');
      a.setAttribute('href', '/');
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', marquer); else marquer();
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[data-retour]') : null;
    if (!a || e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    var depuisLeSite = false;
    try { depuisLeSite = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch (_) { /* rien */ }
    if (depuisLeSite && history.length > 1) { e.preventDefault(); history.back(); return; }
    if (history.length <= 1) {
      e.preventDefault();
      try { window.close(); } catch (_) { /* rien */ }
      // L'onglet n'a pas pu se fermer (ouvert autrement que par un lien du site) : l'accueil.
      setTimeout(function () { location.assign(a.getAttribute('href') || '/'); }, 250);
    }
  });
}());
