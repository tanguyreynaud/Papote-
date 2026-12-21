// « Suis-je éligible ? » (Tanguy 21/12 : « un truc rapide qui pousse à commander plutôt qu'un truc qui perd »).
// Chargé seulement quand la page a son numéro NOVA (var NOVA dans accueil.html et commande.html) : avant, rien de ce
// texte n'est dans le site. Une ou deux questions, toujours une fin qui mène à la commande, sans « Question 1 sur 2 »
// (Tanguy 21/12). Le crédit revient à la personne chez qui le service est rendu ; à l'enfant qui paie seulement si le
// parent touche l'APA (BOFiP BOI-IR-RICI-150-20). Ouvert par tout bouton .elig-btn de la page.
(function () {
  if (!window.NOVA || document.getElementById('elig')) return;
  var surCommande = /commande\.html$/.test(location.pathname) || document.body.classList.contains('page-commande');
  var go = surCommande
    ? '<button type="button" class="btn btn-primary elig-go elig-fin">Continuer ma commande</button>'
    : '<a class="btn btn-primary elig-go" href="commande.html">Commander</a>';
  // Le résultat doit donner envie (Tanguy 21/12 : « une super nouvelle ») : les deux prix barrés, le nouveau en grand.
  var prix = '<div class="elig-gain"><p><s>29,90&nbsp;€</s> <b>14,95&nbsp;€</b> par mois*</p>' +
    '<p><s>60&nbsp;€</s> <b>30&nbsp;€</b> la mise en service*</p></div>';
  var css = [
    '.elig-fond { position: fixed; inset: 0; background: rgba(36, 33, 47, .45); display: flex; align-items: flex-end; justify-content: center; z-index: 60; }',
    '.elig-fond[hidden] { display: none; }',
    '.elig-boite { position: relative; background: var(--surface, #fff); border-radius: 22px 22px 0 0; padding: 1.6rem 1.4rem calc(1.4rem + env(safe-area-inset-bottom, 0px)); width: 100%; max-width: 30rem; max-height: 92vh; overflow: auto; display: grid; gap: .8rem; }',
    '@media (min-width: 760px) { .elig-fond { align-items: center; } .elig-boite { border-radius: 22px; } }',
    '.elig-x { position: absolute; right: .8rem; top: .6rem; border: 0; background: none; font-size: 1.8rem; line-height: 1; color: var(--muted); width: 2.75rem; height: 2.75rem; cursor: pointer; }',
    '.elig-etape { display: grid; gap: .7rem; } .elig-etape[hidden] { display: none; }',
    '.elig-bravo { margin: 0; font-size: .8rem; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; color: var(--accent); }',
    '.elig-boite h3 { margin: 0; font-family: var(--display); font-size: 1.45rem; line-height: 1.2; padding-right: 2rem; }',
    '.elig-aide { margin: -.3rem 0 .2rem; color: var(--muted); font-size: .95rem; }',
    '.elig-choix { text-align: left; font: inherit; font-size: 1.05rem; font-weight: 700; padding: 1rem 1.1rem; border: 2px solid var(--line); border-radius: 14px; background: var(--surface, #fff); color: var(--text); cursor: pointer; }',
    '.elig-choix:first-of-type { border-color: var(--accent); }',
    '.elig-prix { margin: 0; font-size: 1.1rem; color: var(--muted); } .elig-prix b { font-family: var(--display); font-size: 2rem; color: var(--text); }',
    '.elig-gain { background: var(--accent-soft); border-radius: 16px; padding: 1rem 1.1rem; display: grid; gap: .35rem; }',
    '.elig-gain p { margin: 0; color: var(--text); font-size: 1.05rem; } .elig-gain s { color: var(--muted); }',
    '.elig-gain p:first-child b { font-family: var(--display); font-size: 2.4rem; color: var(--accent-strong); }',
    '.elig-gain p + p b { font-size: 1.2rem; color: var(--accent-strong); }',
    '.elig-liste { list-style: none; margin: 0; padding: 0; display: grid; gap: .45rem; color: var(--text); }',
    '.elig-liste li { position: relative; padding-left: 1.6rem; }',
    '.elig-liste li::before { content: ""; position: absolute; left: .1rem; top: .3em; width: .9rem; height: .5rem; border-left: 2.5px solid var(--accent); border-bottom: 2.5px solid var(--accent); transform: rotate(-45deg); }',
    '.elig-go { margin-top: .3rem; width: 100%; }',
    '.elig-deux { display: grid; gap: .6rem; }',
    '.elig-option { border: 2px solid var(--line); border-radius: 14px; padding: .8rem 1rem; display: grid; gap: .2rem; }',
    '.elig-option p { margin: 0; color: var(--muted); font-size: .95rem; } .elig-option p:first-child { color: var(--text); font-size: 1.05rem; }',
    '.elig-option p:first-child b { font-family: var(--display); font-size: 1.6rem; }',
    '.elig-option b { color: var(--text); } .elig-mieux { border-color: var(--accent); background: var(--accent-soft); }',
    '.elig-note[hidden] { display: none; }',
    '.elig-note { margin: .2rem 0 0; font-size: .78rem; color: var(--muted); }'
  ].join('\n');
  var style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  var fond = document.createElement('div');
  fond.className = 'elig-fond';
  fond.id = 'elig';
  fond.hidden = true;
  fond.innerHTML = '<div class="elig-boite" role="dialog" aria-modal="true" aria-labelledby="elig-titre">' +
    '<button type="button" class="elig-x" aria-label="Fermer">×</button>' +
    '<div class="elig-etape" data-e="1"><h3 id="elig-titre">Qui paiera l\u2019abonnement&nbsp;?</h3>' +
      '<button type="button" class="elig-choix" data-va="ok-lui">La personne qui aura la tablette</button>' +
      '<button type="button" class="elig-choix" data-va="2">Moi, pour mon parent</button></div>' +
    '<div class="elig-etape" data-e="2" hidden><h3>Votre parent touche-t-il l\u2019APA&nbsp;?</h3>' +
      '<p class="elig-aide">L\u2019allocation personnalisée d\u2019autonomie, versée par le département.</p>' +
      '<button type="button" class="elig-choix" data-va="ok-apa">Oui</button>' +
      '<button type="button" class="elig-choix" data-va="ok-nom">Non, ou je ne sais pas</button></div>' +
    '<div class="elig-etape" data-e="ok-lui" hidden><p class="elig-bravo">Bonne nouvelle</p><h3>Papote lui revient à moitié prix&nbsp;!</h3>' + prix +
      '<ul class="elig-liste"><li>Même si elle ne paie pas d\u2019impôts&nbsp;: la moitié lui est versée.</li>' +
      '<li>Papote lui envoie l\u2019attestation chaque année. Rien à calculer.</li></ul>' + go + '</div>' +
    '<div class="elig-etape" data-e="ok-apa" hidden><p class="elig-bravo">Bonne nouvelle</p><h3>Papote vous revient à moitié prix&nbsp;!</h3>' + prix +
      '<ul class="elig-liste"><li>Même si vous ne payez pas d\u2019impôts&nbsp;: la moitié vous est versée.</li>' +
      '<li>Papote vous envoie l\u2019attestation chaque année. Rien à calculer.</li></ul>' + go + '</div>' +
    // Pas d'APA (Tanguy 21/12 : l'« astuce » laissait croire qu'on ne pouvait pas simplement payer le plein tarif) :
    // deux façons de payer, côte à côte, la moins chère en premier.
    '<div class="elig-etape" data-e="ok-nom" hidden><p class="elig-bravo">Bon à savoir</p><h3>Deux façons de payer, à vous de choisir</h3>' +
      '<div class="elig-deux">' +
        '<div class="elig-option elig-mieux"><p><b>14,95&nbsp;€</b> par mois*</p><p><b>Au nom de votre parent.</b> Le prélèvement se fait sur son compte&nbsp;: les impôts lui rendent la moitié, même s\u2019il n\u2019est pas imposable.</p></div>' +
        '<div class="elig-option"><p><b>29,90&nbsp;€</b> par mois</p><p><b>À votre nom.</b> Tout compris, sans engagement.</p></div>' +
      '</div>' +
      '<p class="elig-aide">Dans les deux cas, vous commandez et vous gérez tout depuis votre téléphone.</p>' + go + '</div>' +
    '<p class="elig-note">* Crédit d\u2019impôt de 50&nbsp;% des services à la personne, selon votre situation. Papote est déclarée sous le n°&nbsp;<span class="nova-numero"></span>.</p>' +
    '</div>';
  fond.querySelector('.nova-numero').textContent = window.NOVA;
  document.body.appendChild(fond);

  var avant = null;
  function etape(e) {
    fond.querySelectorAll('.elig-etape').forEach(function (x) { x.hidden = x.getAttribute('data-e') !== e; });
    // La mention du crédit d'impôt et du numéro seulement sous un prix (Tanguy 21/12 : inutile sous les questions).
    fond.querySelector('.elig-note').hidden = e === '1' || e === '2';
    var b = fond.querySelector('.elig-etape:not([hidden]) button, .elig-etape:not([hidden]) a');
    if (b) b.focus({ preventScroll: true });
  }
  function fermer() {
    fond.hidden = true;
    document.documentElement.style.overflow = '';
    if (avant) avant.focus({ preventScroll: true });
  }
  function ouvrir(b) {
    avant = b;
    fond.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    etape('1');
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.elig-btn');
    if (b) { e.preventDefault(); ouvrir(b); }
  });
  fond.querySelectorAll('.elig-choix').forEach(function (c) {
    c.addEventListener('click', function () { etape(c.getAttribute('data-va')); });
  });
  fond.querySelectorAll('.elig-fin').forEach(function (c) { c.addEventListener('click', fermer); });
  // Accueil, tablettes toutes parties : « Commander » de la fenêtre fait comme celui du haut (« Être prévenu »).
  fond.querySelectorAll('a.elig-go').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var haut = document.querySelector('.hero .js-commander');
      if (haut && haut.getAttribute('href') !== 'commande.html') { e.preventDefault(); fermer(); haut.click(); }
    });
  });
  fond.querySelector('.elig-x').addEventListener('click', fermer);
  fond.addEventListener('click', function (e) { if (e.target === fond) fermer(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !fond.hidden) fermer(); });
})();
