// Page de commande : deux petites lignes (Tanguy, 22/12), posées par ce fichier, sans rien d'autre à écrire dans la page.
//  - « Plus que 2 tablettes disponibles. » au-dessus des trois lignes qui rassurent, seulement s'il en reste 3 ou moins.
//    Le nombre est le vrai stock (/api/stock, functions/stock.js). « Les suivantes arrivent bientôt. » seulement si des
//    tablettes sont commandées et pas encore reçues. Pas de compte à rebours.
//  - « Commandez avant le 12 mai pour l'offrir à la fête des mères. » sous le titre. La ligne arrive et part toute seule.
(function (racine) {
  'use strict';
  // avant : en commandant la veille au plus tard, l'expédition (5 jours ouvrés) puis Mondial Relay (5 jours ouvrés, CGV
  // art. 8) laissent 3 jours pleins pour retirer le colis avant la fête (vérifié par functions/stock-et-fete.test.js).
  var FETES = [
    { nom: 'la fête des mères', jour: '2027-05-30', montrer: '2027-04-15', avant: '2027-05-12' },
  ];
  var MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

  // « AAAA-MM-JJ » à Paris, où que soit la personne.
  function jourParis(ms) {
    var p = {};
    new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
    return p.year + '-' + p.month + '-' + p.day;
  }
  function phraseFete(ms) {
    var jour = jourParis(ms);
    for (var i = 0; i < FETES.length; i++) {
      var f = FETES[i];
      if (jour >= f.montrer && jour < f.avant) {
        var j = Number(f.avant.slice(8));
        return 'Commandez avant le ' + (j === 1 ? '1er' : j) + '\u00a0' + MOIS[Number(f.avant.slice(5, 7)) - 1] + ' pour l\u2019offrir à ' + f.nom + '.';
      }
    }
    return '';
  }
  // d : la réponse de /api/stock. sienne : la personne revient de son paiement, sa tablette est déjà mise de côté.
  function phraseStock(d) {
    if (!d || d.disponible !== true || d.sienne || !(d.reste >= 1 && d.reste <= 3)) return '';
    return (d.reste === 1 ? 'Dernière tablette disponible.' : 'Plus que ' + d.reste + ' tablettes disponibles.')
      + (d.bientot === true ? ' Les suivantes arrivent bientôt.' : '');
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { FETES: FETES, phraseFete: phraseFete, phraseStock: phraseStock }; return; }

  var style = document.createElement('style');
  style.textContent = '.ligne-fete { margin: .5rem 0 0; font-weight: 700; color: var(--accent-strong); }'
    + '.ligne-stock { margin: .4rem .3rem -.4rem; font-weight: 700; color: var(--accent-strong); }'
    + '.stock-complet .ligne-fete, .stock-complet .ligne-stock, .verif-4g .ligne-fete, .verif-4g .ligne-stock { display: none; }'
    + '@media (prefers-reduced-motion: no-preference) { .ligne-stock { animation: apparait .25s ease-out; } }';
  document.head.appendChild(style);
  function ligne(classe, texte) {
    var p = document.createElement('p');
    p.className = classe;
    p.textContent = texte;
    return p;
  }
  var fete = phraseFete(Date.now());
  var sous = document.getElementById('sous-page');
  if (fete && sous) sous.insertAdjacentElement('afterend', ligne('ligne-fete', fete));
  if (racine.papoteStock) racine.papoteStock.then(function (d) {
    var texte = phraseStock(d);
    var rassure = document.querySelector('main > .rassure');
    if (texte && rassure) rassure.insertAdjacentElement('beforebegin', ligne('ligne-stock', texte));
  }).catch(function () {});
})(this);
