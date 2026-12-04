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
