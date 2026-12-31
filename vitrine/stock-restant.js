// Page de commande : « Plus que 2 tablettes disponibles. » au-dessus des trois lignes qui rassurent (Tanguy, 29/12).
// C'est le serveur qui décide quand il en reste peu et qui donne le vrai nombre (/api/stock, functions/stock.js,
// resteAAnnoncer) ; sans nombre, rien ne s'affiche. « Les suivantes arrivent bientôt. » seulement si des tablettes sont
// commandées et pas encore reçues.
(function (racine) {
  'use strict';
  // d : la réponse de /api/stock. sienne : la personne revient de son paiement, sa tablette est déjà mise de côté.
  function phraseStock(d) {
    if (!d || d.disponible !== true || d.sienne || !(d.reste >= 1)) return '';
    return (d.reste === 1 ? 'Dernière tablette disponible.' : 'Plus que ' + d.reste + ' tablettes disponibles.')
      + (d.bientot === true ? ' Les suivantes arrivent bientôt.' : '');
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { phraseStock: phraseStock }; return; }

  var style = document.createElement('style');
  style.textContent = '.ligne-stock { margin: .4rem .3rem -.4rem; font-weight: 700; color: var(--accent-strong); }'
    + '.stock-complet .ligne-stock, .verif-4g .ligne-stock { display: none; }'
    + '@media (prefers-reduced-motion: no-preference) { .ligne-stock { animation: apparait .25s ease-out; } }';
  document.head.appendChild(style);
  if (racine.papoteStock) racine.papoteStock.then(function (d) {
    var texte = phraseStock(d);
    var rassure = document.querySelector('main > .rassure');
    if (!texte || !rassure) return;
    var p = document.createElement('p');
    p.className = 'ligne-stock';
    p.textContent = texte;
    rassure.insertAdjacentElement('beforebegin', p);
  }).catch(function () {});
})(this);
