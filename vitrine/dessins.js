// Deux petits dessins animés du site (Tanguy, 31/12), chacun dit ce que la page dit :
//   <div class="dessin" data-dessin="prevenu"></div>  « Être prévenu » : le message arrive sur le téléphone (deux fois, puis au repos)
//   <div class="dessin" data-dessin="recue"></div>    page Merci : la commande est reçue, la tablette est mise dans son colis (une fois)
// Pas de camion ni d'envoi ici : rien n'est encore parti. Dessin seul (caché aux lecteurs d'écran). Démarre quand on le
// voit. Téléphone qui demande moins d'animations : image fixe, celle de la fin.
(function () {
  var COEUR = 'M0 9C-12 1-9-8-4.5-8-2-8-.7-6.5 0-5 .7-6.5 2-8 4.5-8 9-8 12 1 0 9z';
  var TITRE = 'font-family="Bricolage Grotesque,sans-serif" font-weight="800"', TEXTE = 'font-family="Atkinson Hyperlegible,sans-serif"';
  function coeur(x, y, e, c) { return '<path transform="translate(' + x + ' ' + y + ') scale(' + e + ')" fill="' + c + '" d="' + COEUR + '"/>'; }
  function a(cls, x, y, dedans) { return '<g transform="translate(' + x + ' ' + y + ')"><g class="' + cls + '">' + dedans + '</g></g>'; }
  function carton(x, y, l, h) { return '<g transform="translate(' + x + ' ' + y + ')"><rect y="' + -h + '" width="' + l + '" height="' + h + '" rx="4" fill="#e8b27c"/><rect y="' + -h + '" width="' + l + '" height="9" rx="4" fill="#d99b60"/><rect x="' + (l / 2 - 6) + '" y="' + -h + '" width="12" height="14" fill="#fbe3c3"/></g>'; }

  var telephone = '<rect x="-118" y="-225" width="236" height="450" rx="36" fill="#1c1917"/><rect x="-107" y="-214" width="214" height="428" rx="27" fill="#fdfaf5"/>'
    + '<rect x="-32" y="-205" width="64" height="13" rx="6.5" fill="#1c1917"/>'
    + '<text y="-106" text-anchor="middle" ' + TITRE + ' font-size="50" fill="#1b1a2e">10:30</text><text y="-80" text-anchor="middle" ' + TEXTE + ' font-size="17" fill="#5d5b74">Bonjour</text>'
    + '<g fill="#efe9de"><rect x="-86" y="78" width="78" height="48" rx="14"/><rect x="8" y="78" width="78" height="48" rx="14"/><rect x="-86" y="138" width="172" height="48" rx="14"/></g>';
  var message = '<rect x="-172" y="-42" width="344" height="92" rx="24" fill="#312e81" opacity=".16"/><rect x="-172" y="-50" width="344" height="92" rx="24" fill="#fff"/>'
    + '<rect x="-154" y="-32" width="56" height="56" rx="14" fill="#4f46e5"/><path d="M-126-23c12 0 21 8 21 18s-9 18-21 18c-3 0-6-.5-8-1.5l-10 5 3-9c-4-3-6-7-6-12.5 0-10 9-18 21-18z" fill="#fff"/>' + coeur(-126, -5, .95, '#4f46e5')
    + '<text x="-82" y="-8" ' + TITRE + ' font-size="25" fill="#1b1a2e">C\'est prêt !</text><text x="-82" y="19" ' + TEXTE + ' font-size="19" fill="#5d5b74">Votre Papote vous attend.</text>';
  var enveloppe = '<rect x="-44" y="-30" width="88" height="60" rx="9" fill="#fff"/><path d="M-41-26L0 8 41-26" fill="none" stroke="#c7d2fe" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>' + coeur(0, 6, 1.5, '#ff4d74');
  var cloche = '<path d="M0-34c-17 0-25 13-25 28 0 18-9 20-9 27h68c0-7-9-9-9-27 0-15-8-28-25-28z" fill="#fbbf24"/><circle cy="-36" r="5" fill="#fbbf24"/><path d="M-10 26a10 9 0 0 0 20 0z" fill="#d97706"/>';

  var DESSINS = {
    prevenu: '<svg viewBox="0 0 560 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="560" height="640" fill="#dbe4ff"/>'
      + '<circle cx="280" cy="325" r="235" fill="#c7d2fe"/><circle cx="280" cy="325" r="170" fill="#b9c4fb"/>'
      + coeur(85, 110, 2.2, '#ff8aa5') + coeur(478, 545, 2.6, '#ff8aa5') + '<circle cx="470" cy="95" r="16" fill="#fde68a"/><circle cx="75" cy="520" r="22" fill="#fde68a"/><circle cx="120" cy="575" r="9" fill="#fff"/><circle cx="410" cy="60" r="7" fill="#fff"/>'
      + a('tel', 280, 335, telephone) + a('enveloppe', 280, 315, enveloppe) + a('message', 280, 334, message)
      + a('cloche', 462, 238, cloche) + a('un', 486, 208, '<circle r="15" fill="#ff4d74"/><text y="7" text-anchor="middle" ' + TITRE + ' font-size="20" fill="#fff">1</text>') + '</svg>',
    recue: '<svg viewBox="0 0 576 240" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><rect width="576" height="240" fill="#dbe4ff"/>'
      // L'atelier : une étagère, une plante, la table.
      + '<circle cx="300" cy="120" r="150" fill="#c7d2fe" opacity=".6"/><rect x="430" y="92" width="128" height="8" rx="4" fill="#a5b4fc"/>' + carton(442, 92, 46, 34) + carton(496, 92, 50, 44)
      + '<g transform="translate(494 200)"><path d="M-4-40C-34-50-34-78-26-84-10-78-2-60 0-42 2-66 14-84 30-86 36-70 24-48 4-40z" fill="#5fae7a"/><path d="M-20-42h40l-6 42h-28z" fill="#fb7185"/></g>'
      + '<rect y="198" width="576" height="42" fill="#f5e7d3"/><rect y="198" width="576" height="6" fill="#e9d5b8"/>'
      + a('fiche', 100, 122, '<g transform="rotate(-5)"><rect x="-54" y="-70" width="108" height="140" rx="10" fill="#4f46e5"/><rect x="-45" y="-58" width="90" height="119" rx="5" fill="#fff"/><rect x="-20" y="-78" width="40" height="16" rx="6" fill="#312e81"/>'
        + '<text y="-32" text-anchor="middle" ' + TITRE + ' font-size="14.5" fill="#1b1a2e">Commande</text><g fill="#dfe3f5"><rect x="-34" y="-18" width="68" height="8" rx="4"/><rect x="-34" y="-2" width="54" height="8" rx="4"/><rect x="-34" y="14" width="62" height="8" rx="4"/></g></g>')
      + a('coche', 146, 172, '<circle r="24" fill="#fff"/><circle r="20" fill="#16a34a"/><path d="M-9 0l6 7L10-7" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>')
      // La tablette descend derrière la face avant du carton : elle y entre vraiment.
      + a('tablette', 318, 156, '<rect x="-64" y="-41" width="128" height="82" rx="11" fill="#1c1917"/><rect x="-56" y="-33" width="112" height="66" rx="5" fill="#fff7ed"/>' + coeur(0, 0, 2, '#ff4d74'))
      + '<rect x="238" y="112" width="160" height="90" rx="5" fill="#e8b27c"/><rect x="238" y="112" width="160" height="7" fill="#d99b60"/>'
      + a('rabat-g', 238, 113, '<rect y="-8" width="80" height="9" rx="3" fill="#d99b60"/>') + a('rabat-d', 398, 113, '<rect x="-80" y="-8" width="80" height="9" rx="3" fill="#d99b60"/>')
      + a('ruban', 318, 105, '<rect x="-11" width="22" height="30" rx="2" fill="#fbe3c3"/>')
      + a('etiquette', 318, 166, '<rect x="-50" y="-19" width="100" height="38" rx="8" fill="#fff"/>' + coeur(-33, 0, 1, '#ff4d74') + '<text x="-18" y="7" ' + TITRE + ' font-size="18" fill="#1b1a2e">Papote</text>')
      + a('joie', 318, 68, coeur(0, 0, 2, '#ff4d74') + coeur(-34, 14, 1.1, '#ff8aa5') + coeur(32, 12, 1.2, '#ff8aa5')) + '</svg>'
  };
  // Images clés. Hors lecture (.joue absent) il n'y en a aucune : le dessin est dans son état de fin.
  var POP = 'cubic-bezier(.2,.7,.3,1)';
  var CLES = {
    prevenu: {
      message: '0%{opacity:1;transform:none}7%,32%{opacity:0;transform:scale(.4)}37%{opacity:1;transform:scale(1.07)}41%,100%{opacity:1;transform:none}',
      un: '0%{opacity:1;transform:none}7%,35%{opacity:0;transform:scale(0)}40%{opacity:1;transform:scale(1.3)}44%,100%{opacity:1;transform:none}',
      enveloppe: '0%,10%{opacity:0;transform:translate(-330px,60px) rotate(-16deg)}13%{opacity:1}22%{transform:translate(-150px,-70px) rotate(8deg)}30%{opacity:1;transform:translate(0,0) scale(.8)}33%,100%{opacity:0;transform:scale(.3)}',
      tel: '0%,31%,45%,100%{transform:none}33%,37%,41%{transform:rotate(-1.6deg)}35%,39%,43%{transform:rotate(1.6deg)}',
      cloche: '0%,33%,58%,100%{transform:none}36%,44%{transform:rotate(-17deg)}40%,48%{transform:rotate(17deg)}52%{transform:rotate(-8deg)}55%{transform:rotate(5deg)}'
    },
    recue: {
      fiche: '0%{opacity:0;transform:translateX(-150px) rotate(-14deg)}9%{opacity:1;transform:translateX(8px)}12%,100%{opacity:1;transform:none}',
      coche: '0%,16%{opacity:0;transform:scale(0)}21%{opacity:1;transform:scale(1.3)}25%,100%{opacity:1;transform:none}',
      tablette: '0%,28%{opacity:0;transform:translateY(-150px)}33%{opacity:1;transform:translateY(-106px)}42%{opacity:1;transform:translateY(-106px);animation-timing-function:cubic-bezier(.5,0,.7,1)}54%,100%{opacity:1;transform:none}',
      'rabat-g': '0%,57%{transform:rotate(-128deg)}64%,100%{transform:none}',
      'rabat-d': '0%,60%{transform:rotate(128deg)}67%,100%{transform:none}',
      ruban: '0%,69%{transform:scaleY(0)}74%,100%{transform:none}',
      etiquette: '0%,77%{opacity:0;transform:scale(1.8) rotate(-12deg)}83%,100%{opacity:1;transform:none}',
      joie: '0%,85%{opacity:0;transform:translateY(26px) scale(0)}91%{opacity:1;transform:scale(1.2)}95%,100%{opacity:1;transform:none}'
    }
  };
  var css = '.dessin svg{display:block;width:100%;height:100%}.dessin g[class]{transform-box:fill-box;transform-origin:50% 50%}'
    + '.dessin g.cloche{transform-origin:50% 0}.dessin g.rabat-g{transform-origin:0 100%}.dessin g.rabat-d{transform-origin:100% 100%}.dessin g.ruban{transform-origin:50% 0}'
    + '.dessin.joue g[class]{animation-fill-mode:both;animation-timing-function:' + POP + '}'
    + '.dessin[data-dessin="prevenu"] g[class]{animation-duration:7s;animation-iteration-count:2}.dessin[data-dessin="recue"] g[class]{animation-duration:7s}';
  Object.keys(CLES).forEach(function (d) {
    Object.keys(CLES[d]).forEach(function (n) {
      css += '@keyframes ' + d + '-' + n + '{' + CLES[d][n] + '}.dessin.joue[data-dessin="' + d + '"] .' + n + '{animation-name:' + d + '-' + n + '}';
    });
  });
  var places = document.querySelectorAll('.dessin[data-dessin]');
  if (!places.length) return;
  var style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);
  var calme = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  places.forEach(function (p) {
    p.innerHTML = DESSINS[p.dataset.dessin] || '';
    if (calme) return;
    if (!('IntersectionObserver' in window)) { p.classList.add('joue'); return; }
    var o = new IntersectionObserver(function (l) {
      if (!l.some(function (e) { return e.isIntersecting; })) return;
      o.disconnect(); p.classList.add('joue');
    }, { threshold: .5 });
    o.observe(p);
  });
})();
