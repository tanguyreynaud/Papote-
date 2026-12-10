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

  // Le clavier se range tout seul après un envoi ou une validation (Tanguy, 07/12 : « le clavier doit se ranger tout seul
  // quand on clique sur envoyer, il faut juste que ce soit logique ») : bouton d'envoi, bouton principal, touche Entrée
  // d'un champ d'une ligne. On voit alors la réponse, le message parti ou l'erreur. Deux cas où il reste : le champ est
  // encore vide (rien n'est parti, la personne va écrire), ou la main est passée à un autre champ (étape suivante).
  function ranger(c) {
    // Vide ou non : regardé tout de suite, l'envoi vide souvent le champ (message parti).
    if (!tactile() || !champ(c) || !String(c.value == null ? c.textContent || '' : c.value).trim()) return;
    setTimeout(function () { if (document.activeElement === c) c.blur(); }, 0);
  }
  // Le PREMIER toucher sur « Envoyer » envoie (Tanguy, 09/12, chat d'aide sur Chrome d'Android : « j'ai dû cliquer 2
  // fois », le premier toucher n'avait fait que ranger le clavier). En touchant un bouton, le navigateur lui donne la
  // main : le champ la perd, le clavier commence à partir et la page se remet en place sous le doigt, avant que le
  // toucher soit compté. Clavier ouvert, le champ GARDE donc la main pendant le toucher d'un bouton d'envoi ou de
  // validation : rien ne bouge, le toucher fait son action, et c'est seulement ensuite que le clavier se range.
  var ENVOI = 'button.primary, button[type=submit], input[type=submit], .ps-saisie button';
  document.addEventListener('mousedown', function (e) {
    if (tactile() && champ(document.activeElement) && e.target && e.target.closest && e.target.closest(ENVOI)) e.preventDefault();
  }, true);
  document.addEventListener('submit', function () { ranger(document.activeElement); }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing && e.target && e.target.matches && e.target.matches('input')) ranger(e.target); }, true);
  // Mot en cours de frappe (souligné par le clavier d'Android) quand on touche « Envoyer » : le champ garde la main
  // (règle juste au-dessus), donc le mot n'est pas encore validé par le clavier. La page vide le champ, puis le clavier
  // valide son mot en partant et le remet dans le champ vidé (claviers Samsung et certains Gboard) : on croit que rien
  // n'est parti et l'on touche « Envoyer » une 2e fois (4e passe clavier, 10/12). Le mot est donc validé AVANT l'envoi.
  var compose = false;
  document.addEventListener('compositionstart', function () { compose = true; }, true);
  document.addEventListener('compositionend', function () { compose = false; }, true);
  document.addEventListener('click', function (e) {
    if (!e.target || !e.target.closest || !e.target.closest(ENVOI)) return;
    var c = document.activeElement;
    if (compose && tactile() && champ(c)) { compose = false; c.blur(); return; }
    ranger(c);
  }, true);
}());

// « Retour » en haut des pages (data-retour) : il ramène là où l'on était sur le site, au même endroit de la page
// (Tanguy, 07/12 : chaque Retour et chaque Annuler ramène au bon endroit). Page ouverte depuis un e-mail, un moteur de
// recherche ou un nouvel onglet : il n'y a pas d'« avant » sur le site, le lien mène simplement à l'accueil (avant,
// il pouvait renvoyer vers le site d'où l'on venait, ou ne rien faire). data-retour="2" : deux pas en arrière, pour
// un « Annuler » posé sur la deuxième étape d'une page.
(function () {
  var papote = function (h) { return h === location.hostname || (/(^|\.)mapapote\.fr$/.test(h) && /(^|\.)mapapote\.fr$/.test(location.hostname)); };
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[data-retour]') : null;
    if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
    var pas = Number(a.getAttribute('data-retour')) || 1;
    var etape = !!(history.state && history.state.papoteEtape); // étape de cette page même (résiliation)
    var vient = '';
    try { vient = new URL(document.referrer).hostname; } catch (_) {}
    if (pas === 1 && etape) { e.preventDefault(); history.back(); return; }
    // Page du site ouverte dans un nouvel onglet (les CGV depuis la commande) : l'onglet se ferme et l'on retrouve
    // la page d'où l'on vient, sa commande intacte ; s'il ne peut pas se fermer : l'accueil.
    if (papote(vient) && history.length <= 1) {
      e.preventDefault();
      try { window.close(); } catch (_) {}
      setTimeout(function () { location.assign(a.getAttribute('href') || '/'); }, 250);
      return;
    }
    if (!papote(vient) || history.length <= pas) return; // lien ordinaire : l'accueil
    e.preventDefault();
    history.go(-pas);
  });
})();
