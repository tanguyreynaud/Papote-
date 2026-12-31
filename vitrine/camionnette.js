// La camionnette Papote (idée de Tanguy, 31/12) : la même sur « Être prévenu » et sur la page Merci.
//   <div class="camion" data-camion="charge"></div>  elle attend, se remplit, part, revient (deux fois, puis au repos)
//   <div class="camion" data-camion="route"></div>   votre colis monte dedans et roule jusqu'au point relais (une fois)
// Dessin seul (caché aux lecteurs d'écran). Démarre quand on le voit. Téléphone qui demande moins d'animations : image fixe.
(function () {
  var COEUR = 'M0 9C-12 1-9-8-4.5-8-2-8-.7-6.5 0-5 .7-6.5 2-8 4.5-8 9-8 12 1 0 9z';
  function coeur(x, y, e, c) { return '<path transform="translate(' + x + ' ' + y + ') scale(' + e + ')" fill="' + c + '" d="' + COEUR + '"/>'; }
  // Colis de 46 x 38, posé sur son coin bas gauche.
  function colis(cls, x, y) {
    return '<g transform="translate(' + x + ' ' + y + ')"><g class="cx ' + cls + '"><g class="cy"><g class="cp">'
      + '<rect y="-38" width="46" height="38" rx="5" fill="#e8b27c"/><path d="M0-33a5 5 0 0 1 5-5h36a5 5 0 0 1 5 5v5H0z" fill="#d99b60"/>'
      + '<rect x="18" y="-38" width="10" height="10" fill="#fbe3c3"/>' + coeur(23, -14, .95, '#ff4d74') + '</g></g></g></g>';
  }
  function roue(x) {
    return '<circle cx="' + x + '" cy="-24" r="31" fill="#312e81"/><g transform="translate(' + x + ' -24)"><circle r="24" fill="#24212f"/><g class="roue"><circle r="12" fill="#e9e1d4"/>'
      + '<path d="M0-12V12M-12 0H12" stroke="#a8a29e" stroke-width="3"/></g><circle r="3.5" fill="#24212f"/></g>';
  }
  function van(boites) {
    return '<g class="van"><ellipse cx="136" cy="1" rx="140" ry="7" fill="#1b1a2e" opacity=".12"/><g class="caisse">'
      + '<path d="M16-156H190C208-156 216-147 226-126L243-90 263-80Q274-74 274-60V-32Q274-22 264-22H10Q0-22 0-32V-140Q0-156 16-156Z" fill="#4f46e5"/>'
      + '<path d="M0-52H274V-32Q274-22 264-22H10Q0-22 0-32Z" fill="#4338ca"/>'
      + '<path d="M198-140h2q9 0 14 10l18 38h-34z" fill="#dbeafe"/><path d="M206-140l20 48h-9l-19-44v-4z" fill="#fff" opacity=".7"/>'
      + '<rect x="196" y="-80" width="16" height="5" rx="2.5" fill="#312e81"/><rect x="262" y="-68" width="12" height="15" rx="5" fill="#fde68a"/>'
      + '<rect x="80" y="-142" width="104" height="92" rx="7" fill="#1e1b4b"/></g>' + boites
      + '<g class="caisse"><g clip-path="url(#porte-camion)"><g class="porte"><rect x="80" y="-142" width="104" height="92" rx="7" fill="#fdfaf5"/>'
      + coeur(132, -110, 1.7, '#ff4d74') + '<text x="132" y="-70" text-anchor="middle" font-family="Bricolage Grotesque,sans-serif" font-weight="800" font-size="24" fill="#1b1a2e">Papote</text></g></g>'
      + '<rect x="80" y="-142" width="104" height="92" rx="7" fill="none" stroke="#312e81" stroke-width="4"/></g>'
      + roue(44) + roue(222) + '</g>';
  }
  var PORTE = '<defs><clipPath id="porte-camion"><rect x="80" y="-142" width="104" height="92" rx="7"/></clipPath></defs>';
  function arbre(x, y, e, c) { return '<g transform="translate(' + x + ' ' + y + ') scale(' + e + ')"><rect x="-4" y="-34" width="8" height="34" fill="#a16207"/><circle cy="-52" r="27" fill="' + c + '"/><circle cx="-13" cy="-38" r="17" fill="' + c + '"/><circle cx="14" cy="-39" r="16" fill="' + c + '"/></g>'; }
  function maison(x, y, mur, toit) { return '<g transform="translate(' + x + ' ' + y + ')"><rect y="-46" width="58" height="46" fill="' + mur + '"/><path d="M-7-45L29-74 65-45z" fill="' + toit + '"/><rect x="9" y="-33" width="14" height="14" rx="2" fill="#fef3c7"/><rect x="34" y="-28" width="14" height="28" rx="2" fill="#7c5a43"/></g>'; }
  function nuage(x, y, e) { return '<g transform="translate(' + x + ' ' + y + ') scale(' + e + ')" fill="#fff" opacity=".9"><circle r="20"/><circle cx="24" cy="-9" r="25"/><circle cx="50" r="18"/><rect x="-6" width="60" height="19" rx="9"/></g>'; }
  function boutique(x) {
    var s = ''; for (var i = 0; i < 6; i++) s += '<path d="M' + (i * 23) + '-104h23v18a11.5 9 0 0 1-23 0z" fill="' + (i % 2 ? '#fff' : '#ff4d74') + '"/>';
    return '<g transform="translate(' + x + ' 196)"><rect x="6" y="-128" width="126" height="128" fill="#fff7ed"/><rect x="-2" y="-138" width="142" height="14" rx="4" fill="#9a3412"/>'
      + '<rect x="18" y="-76" width="56" height="50" rx="4" fill="#bae6fd"/><rect x="86" y="-76" width="34" height="76" rx="4" fill="#7c5a43"/><circle cx="93" cy="-36" r="2.5" fill="#fde68a"/>'
      + '<g transform="translate(29 -28)"><rect y="-24" width="30" height="24" rx="3" fill="#e8b27c"/><rect x="11" y="-24" width="8" height="8" fill="#fbe3c3"/></g>' + s + '</g>';
  }
  var DESSINS = {
    charge: '<svg viewBox="0 0 560 640" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' + PORTE
      + '<rect width="560" height="640" fill="#dbe4ff"/><circle cx="440" cy="120" r="46" fill="#fde68a"/>' + nuage(90, 110, 1.3) + nuage(290, 235, .9) + nuage(430, 300, .6)
      + '<g transform="translate(0 120)">'
      + '<path d="M0 330Q110 230 250 300T560 250V520H0z" fill="#c7e8cf"/><path d="M0 375Q170 300 330 355T560 330V520H0z" fill="#a7d9b4"/>'
      + maison(36, 352, '#fff', '#f59e8b') + maison(100, 345, '#fff7ed', '#fb7185') + arbre(200, 372, 1, '#5fae7a') + arbre(505, 362, 1.15, '#5fae7a')
      + '<rect y="400" width="560" height="120" fill="#f5e7d3"/><rect y="400" width="560" height="7" fill="#e9d5b8"/>'
      + '<g transform="translate(232 468) scale(1.06)">' + van(colis('c1', -184, 0) + colis('c2', -130, 0) + colis('c3', -157, -38)) + '</g></g></svg>',
    route: '<svg viewBox="0 0 576 240" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' + PORTE
      + '<rect width="576" height="240" fill="#dbe4ff"/><circle cx="390" cy="46" r="22" fill="#fde68a"/>'
      + '<g class="loin">' + nuage(70, 46, .7) + nuage(330, 34, .6) + '<path d="M-10 150Q110 80 250 130T520 105 780 130V240H-10z" fill="#c7e8cf"/></g>'
      + '<g class="pres">' + maison(330, 196, '#fff', '#f59e8b') + arbre(440, 196, 1, '#5fae7a') + arbre(560, 196, .8, '#6fbd89') + maison(660, 196, '#fff7ed', '#fb7185')
      + arbre(780, 196, 1.1, '#5fae7a') + arbre(860, 196, .85, '#6fbd89') + boutique(1010) + '</g>'
      + '<rect y="196" width="576" height="44" fill="#f5e7d3"/><rect y="196" width="576" height="5" fill="#e9d5b8"/>'
      + '<g class="pointilles"><path d="M0 230H1400" stroke="#fff" stroke-width="4" stroke-dasharray="26 22"/></g>'
      + '<g transform="translate(112 220) scale(.94)">' + van(colis('c1', -88, 0)) + '</g>'
      + '<g transform="translate(454 44)"><g class="arrive">' + coeur(0, 0, 2.1, '#ff4d74') + coeur(34, 14, 1.1, '#ff8aa5') + '</g></g></svg>'
  };
  // Un saut = trois mouvements réunis : avancer (cx), monter puis redescendre (cy), s'écraser un peu à l'arrivée (cp).
  function saut(nom, scene, debut, fin, dx, dy, pop) {
    var m = (debut + fin) / 2, z = pop ? pop : null;
    var r = '@keyframes ' + nom + 'x{0%,' + debut + '%{transform:none}' + fin + '%' + (z ? ',' + z[0] + '%' : ',100%') + '{transform:translateX(' + dx + 'px)}' + (z ? (z[0] + .1) + '%,100%{transform:none}' : '') + '}'
      + '@keyframes ' + nom + 'y{0%,' + debut + '%{transform:none;animation-timing-function:cubic-bezier(.2,.6,.4,1)}' + m + '%{transform:translateY(' + (dy - 62) + 'px);animation-timing-function:cubic-bezier(.6,0,.8,.4)}'
      + fin + '%' + (z ? ',' + z[0] + '%' : ',100%') + '{transform:translateY(' + dy + 'px)}' + (z ? (z[0] + .1) + '%,100%{transform:none}' : '') + '}'
      + '@keyframes ' + nom + 'p{0%,' + (debut - 3) + '%{transform:none;opacity:1}' + (debut - 1) + '%{transform:scale(1.08,.86)}' + debut + '%,' + fin + '%{transform:none}' + (fin + 1.5) + '%{transform:scale(1.1,.86)}' + (fin + 3.5) + '%{transform:none;opacity:1}'
      + (z ? z[0] + '%{transform:none;opacity:1}' + (z[0] + .1) + '%,' + z[1] + '%{opacity:0;transform:scale(.3)}' + (z[1] + 3) + '%{opacity:1;transform:scale(1.12)}' + (z[1] + 5) + '%,100%{transform:none;opacity:1}' : '100%{transform:none;opacity:1}') + '}';
    var s = '.camion.joue[data-camion="' + scene + '"] .' + nom.slice(1);
    return r + s + '{animation-name:' + nom + 'x}' + s + ' .cy{animation-name:' + nom + 'y}' + s + ' .cp{animation-name:' + nom + 'p}';
  }
  var css = '.camion svg{display:block;width:100%;height:100%}.camion .cp{transform-box:fill-box;transform-origin:50% 100%}.camion .roue,.camion .arrive{transform-box:fill-box;transform-origin:50% 50%}'
    + '.camion[data-camion="charge"] .porte{transform:translateX(110px)}'
    // Au repos (avant de jouer, ou image fixe) : « charge » attend ses colis, « route » est arrivée au point relais.
    + '.camion[data-camion="route"]:not(.joue) :is(.pres,.pointilles){transform:translateX(-616px)}.camion[data-camion="route"]:not(.joue) .loin{transform:translateX(-120px)}.camion[data-camion="route"]:not(.joue) .c1{opacity:0}'
    + '.camion.joue g[class]{animation-duration:var(--t);animation-iteration-count:var(--n);animation-fill-mode:both;animation-timing-function:linear}'
    + '.camion[data-camion="charge"]{--t:10s;--n:2}.camion[data-camion="route"]{--t:8s;--n:1}'
    + saut('ac1', 'charge', 7, 14, 272, -52, [58, 80]) + saut('ac2', 'charge', 18, 25, 264, -52, [58, 84]) + saut('ac3', 'charge', 29, 36, 268, -52, [58, 88]) + saut('bc1', 'route', 9, 18, 197, -52)
    + '@keyframes a-caisse{0%,14%,18%,25%,29%,36%,40%,48%,76%,79%,100%{transform:none}15.500%,26.500%,37.500%,77%{transform:translateY(4px)}}'
    + '@keyframes a-porte{0%,40%{transform:translateX(110px)}46%,60%{transform:none}60.100%,100%{transform:translateX(110px)}}'
    + '@keyframes a-van{0%,48%{transform:none;animation-timing-function:cubic-bezier(.6,0,.9,.6)}59%{transform:translateX(420px)}59.100%,64%{transform:translateX(-620px);animation-timing-function:cubic-bezier(.1,.5,.3,1)}76%,100%{transform:none}}'
    + '@keyframes a-roue{0%,48%{transform:none;animation-timing-function:ease-in}59%{transform:rotate(720deg)}59.100%,64%{transform:rotate(-1080deg);animation-timing-function:cubic-bezier(.1,.5,.3,1)}76%,100%{transform:none}}'
    + '@keyframes b-caisse{0%,18%,22%,34%,86%,100%{transform:none}19.500%{transform:translateY(4px)}40%,50%,60%,70%{transform:translateY(-2.5px)}45%,55%,65%,75%{transform:translateY(1px)}}'
    + '@keyframes b-porte{0%,23%{transform:translateX(110px)}31%,100%{transform:none}}'
    + '@keyframes b-pres{0%,34%{transform:none;animation-timing-function:cubic-bezier(.45,0,.3,1)}86%,100%{transform:translateX(-616px)}}'
    + '@keyframes b-loin{0%,34%{transform:none;animation-timing-function:cubic-bezier(.45,0,.3,1)}86%,100%{transform:translateX(-120px)}}'
    + '@keyframes b-roue{0%,34%{transform:none;animation-timing-function:cubic-bezier(.45,0,.3,1)}86%,100%{transform:rotate(1565deg)}}'
    + '@keyframes b-arrive{0%,86%{transform:scale(0)}92%{transform:scale(1.25)}96%,100%{transform:none}}'
    + ['caisse', 'porte', 'van', 'roue'].map(function (n) { return '.camion.joue[data-camion="charge"] .' + n + '{animation-name:a-' + n + '}'; }).join('')
    + ['caisse', 'porte', 'pres', 'loin', 'roue', 'arrive'].map(function (n) { return '.camion.joue[data-camion="route"] .' + n + '{animation-name:b-' + n + '}'; }).join('')
    + '.camion.joue[data-camion="route"] .pointilles{animation-name:b-pres}';
  var places = document.querySelectorAll('.camion[data-camion]');
  if (!places.length) return;
  var style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);
  var calme = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  places.forEach(function (p) {
    p.innerHTML = DESSINS[p.dataset.camion] || '';
    if (calme) return;
    if (!('IntersectionObserver' in window)) { p.classList.add('joue'); return; }
    var o = new IntersectionObserver(function (l) {
      if (!l.some(function (e) { return e.isIntersecting; })) return;
      o.disconnect(); p.classList.add('joue');
    }, { threshold: .5 });
    o.observe(p);
  });
})();
