// Chat de support Papote : bouton « Une question ? » en bas de page qui ouvre une petite
// conversation avec l'assistant (fonction supportChat). Fichier autonome, à inclure par
//   <script src="https://mapapote.fr/chat-support.js" defer></script>
// sur le site vitrine comme dans l'appli famille. Attributs facultatifs sur la balise :
//   data-cote="gauche"   bouton à gauche (par défaut à droite)
//   data-bas="96"        distance au bas de l'écran en pixels (par défaut 20)
(function () {
  if (window.__papoteSupport) return;
  window.__papoteSupport = true;

  var API = 'https://europe-west1-papote-famille.cloudfunctions.net/supportChat';
  var EMAIL = 'contact@mapapote.fr';
  var CLE = 'papote-support';
  var CLE_CONTACT = 'papote-support-contact';
  var script = document.currentScript || {};
  var cote = script.dataset && script.dataset.cote === 'gauche' ? 'left' : 'right';
  var bas = (script.dataset && parseInt(script.dataset.bas, 10)) || 20;
  // Dans l'appli famille, la personne est déjà cliente : l'assistant la guide dans l'appli.
  var PAGE = ['papote-famille.web.app', 'app.mapapote.fr'].indexOf(location.hostname) !== -1 ? 'appli' : 'site';
  // Dans l'appli : petite demande guidée (motif, questions, photos) quand l'assistant passe la main (chat-declaration.js).
  if (PAGE === 'appli' && script.src) {
    var decl = document.createElement('script');
    decl.src = script.src.replace(/chat-support\.js([?#].*)?$/, 'chat-declaration.js');
    decl.defer = true;
    document.head.appendChild(decl);
  }
  var SUGGESTIONS = PAGE === 'appli' ? ['La tablette ne répond plus', 'Comment inviter un proche ?', 'Régler le volume de la tablette'] : ['Combien ça coûte ?', 'Faut-il une box internet ?', 'Comment se passe l’installation ?'];

  // Boutons que l'assistant peut proposer sous sa réponse (le serveur renvoie actions: ['depanner']).
  // Sur le site : de simples liens. Dans l'appli : l'appli déclare window.papoteAller(nom), qui ouvre
  // l'écran et rend true ; sans elle (ancienne version de l'appli), aucun bouton n'est affiché.
  // Aucun bouton n'agit à la place de la personne : il ouvre l'écran, c'est elle qui appuie ensuite.
  var ECRANS = {
    depanner: 'Ouvrir « Dépanner la tablette »', abonnement: 'Ouvrir mon abonnement', wifi: 'Ouvrir le réglage du Wi-Fi',
    inviter: 'Ouvrir « Inviter »', membres: 'Voir les membres', volumes: 'Ouvrir « Volumes »', nuit: 'Ouvrir « Écran éteint la nuit »',
    options: 'Ouvrir les options de la tablette', notifications: 'Ouvrir les notifications', photos: 'Ouvrir les photos',
    messages: 'Ouvrir les messages', agenda: 'Ouvrir l’agenda', profil: 'Ouvrir mon profil',
  };
  var LIENS = {
    commander: ['Commander', 'commande.html'], resilier: ['Ouvrir la page pour résilier', 'resilier.html'],
    cgv: ['Lire les conditions de vente', 'cgv.html'], confidentialite: ['Lire la page de confidentialité', 'confidentialite.html'],
    appli: ['Ouvrir l’appli famille', 'https://app.mapapote.fr/'],
  };
  // Du site vers l'appli : le bouton « Dans l'appli » ouvre app.mapapote.fr avec, dans le fragment de l'adresse
  // (après #, jamais envoyé à un serveur), l'écran à ouvrir et les derniers messages. La bulle de l'appli les
  // reprend, efface le fragment, puis ouvre l'écran dès que la personne est connectée.
  var APPLI = 'https://app.mapapote.fr/';
  var CLE_SUITE = 'papote-support-suite';
  var SUITE_MESSAGES = 6, SUITE_CARACTERES = 1200, SUITE_MINUTES = 30;
  function versBase64(texte) {
    return btoa(unescape(encodeURIComponent(texte))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function depuisBase64(code) {
    return decodeURIComponent(escape(atob(code.replace(/-/g, '+').replace(/_/g, '/'))));
  }
  function lienAppli(nom, messages) {
    var m = messages.slice(-SUITE_MESSAGES).map(function (x) { return { r: x.role === 'user' ? 'u' : 'a', c: String(x.content).slice(0, SUITE_CARACTERES) }; });
    return APPLI + '#chat=' + versBase64(JSON.stringify({ a: nom, m: m }));
  }
  // Fragment #chat=… lu une seule fois : rien n'en est gardé s'il est mal formé.
  function lireSuite() {
    var trouve = /(?:^|[#&])chat=([A-Za-z0-9_-]+)/.exec(location.hash || '');
    if (!trouve) return null;
    try {
      var reste = location.hash.slice(1).split('&').filter(function (x) { return x && x.indexOf('chat=') !== 0; }).join('&');
      history.replaceState(history.state, '', location.pathname + location.search + (reste ? '#' + reste : ''));
    } catch (e) { /* adresse inchangée */ }
    try {
      var d = JSON.parse(depuisBase64(trouve[1]));
      var messages = (Array.isArray(d.m) ? d.m : []).slice(-SUITE_MESSAGES).filter(function (x) {
        return x && (x.r === 'u' || x.r === 'a') && typeof x.c === 'string' && x.c.trim();
      }).map(function (x) { return { role: x.r === 'u' ? 'user' : 'assistant', content: x.c.slice(0, SUITE_CARACTERES) }; });
      while (messages.length && messages[0].role !== 'user') messages.shift();
      return { ecran: Object.prototype.hasOwnProperty.call(ECRANS, d.a) ? d.a : null, messages: messages };
    } catch (e) { return null; }
  }

  var css = '' +
    '.ps-bouton,.ps-panneau{--ps-fond:#fdfaf5;--ps-carte:#fff;--ps-texte:#24212f;--ps-gris:#5f5a6b;--ps-ligne:#e9e1d4;--ps-indigo:#4f46e5;--ps-indigo-fonce:#3730a3;--ps-doux:#e8e6fd;' +
    'font-family:"Atkinson Hyperlegible","Segoe UI",system-ui,sans-serif;position:fixed;z-index:2147483000;' + cote + ':20px;bottom:' + bas + 'px}' +
    '.ps-bouton{display:flex;align-items:center;gap:.5rem;border:0;border-radius:999px;background:var(--ps-indigo);color:#fff;font-family:inherit;font-weight:700;font-size:1.05rem;line-height:1;padding:.9rem 1.2rem;box-shadow:0 6px 20px rgba(36,33,47,.25);cursor:pointer}' +
    '.ps-bouton:hover{background:var(--ps-indigo-fonce)}' +
    // Téléphone, clavier ouvert : la bulle ne recouvre pas le champ en train d'être rempli.
    '@media (hover:none) and (pointer:coarse){body:has(:is(input:not([type=checkbox],[type=radio],[type=range],[type=file],[type=button],[type=submit]),textarea):focus) .ps-bouton{display:none}}' +
    '.ps-bouton:focus-visible,.ps-panneau button:focus-visible,.ps-panneau textarea:focus-visible{outline:3px solid #4338ca;outline-offset:2px}' +
    '.ps-panneau{width:min(380px,calc(100vw - 32px));height:min(560px,calc(100vh - ' + (bas + 40) + 'px));display:none;flex-direction:column;background:var(--ps-fond);color:var(--ps-texte);border:1px solid var(--ps-ligne);border-radius:18px;box-shadow:0 12px 40px rgba(36,33,47,.28);overflow:hidden}' +
    '.ps-panneau.ps-ouvert{display:flex}' +
    '.ps-tete{display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding:.9rem 1rem;background:var(--ps-carte);border-bottom:1px solid var(--ps-ligne)}' +
    '.ps-tete strong{font:700 1.15rem/1.2 "Bricolage Grotesque","Segoe UI",system-ui,sans-serif}' +
    '.ps-tete button{border:0;background:none;color:var(--ps-gris);font-size:1.6rem;line-height:1;cursor:pointer;min-width:44px;min-height:44px;padding:.2rem .5rem;border-radius:8px}' +
    '.ps-fil{flex:1;overflow-y:auto;padding:1rem;display:flex;flex-direction:column;gap:.6rem}' +
    // Un bouton (« Dans l'appli : … », overflow:hidden) se laissait écraser par le fil quand il déborde : moitié de
    // bouton, texte coupé (iPhone, 19/11). Aucun élément du fil ne rétrécit.
    '.ps-fil>*{flex-shrink:0}' +
    '.ps-msg{max-width:85%;padding:.7rem .9rem;border-radius:14px;font-size:1.05rem;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere}' +
    '.ps-msg a{color:inherit}' +
    '.ps-ia{align-self:flex-start;background:var(--ps-carte);border:1px solid var(--ps-ligne)}' +
    '.ps-moi{align-self:flex-end;background:var(--ps-indigo);color:#fff}' +
    '.ps-attente{display:flex;align-items:center;gap:.35rem;min-height:2.9rem;padding:.9rem 1rem}' +
    '.ps-attente span{width:.6rem;height:.6rem;border-radius:50%;background:var(--ps-indigo);animation:ps-point 1.2s ease-in-out infinite}' +
    '.ps-attente span:nth-child(2){animation-delay:.15s}.ps-attente span:nth-child(3){animation-delay:.3s}' +
    '@keyframes ps-point{0%,60%,100%{transform:translateY(0);opacity:.35}30%{transform:translateY(-.35rem);opacity:1}}' +
    '@media (prefers-reduced-motion:reduce){.ps-attente span{animation:none;opacity:.7}}' +
    // Animations douces (Tanguy, 24/11) : la fenêtre du chat s'ouvre en montant un peu (ordinateur) ou glisse du bas
    // de l'écran, sans transparence (téléphone, plein écran), et se referme de même (classe ps-ferme, posée 0,2 s par
    // ouvrir) ; la bulle revient en fondu ; chaque nouveau message arrive en fondu ; tout bouton s'enfonce un peu sous
    // le doigt. Rien si le téléphone demande moins d'animations.
    '.ps-panneau.ps-ferme{display:flex;pointer-events:none}' +
    '@keyframes ps-monte{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}' +
    '@keyframes ps-glisse{from{transform:translateY(100%)}to{transform:none}}' +
    '@keyframes ps-fondu{from{opacity:0}to{opacity:1}}' +
    '@media (prefers-reduced-motion:no-preference){.ps-panneau.ps-ouvert{animation:ps-monte .22s cubic-bezier(.2,.7,.2,1)}.ps-msg,.ps-rappel{animation:ps-monte .25s ease-out}.ps-bouton{animation:ps-fondu .2s ease-out;transition:background-color .15s,scale .1s}.ps-bouton:active,.ps-panneau button:not(:disabled):active,.ps-panneau .ps-aller:active{scale:.96}}' +
    '@media (prefers-reduced-motion:no-preference) and (max-width:600px){.ps-panneau.ps-ouvert{animation:ps-glisse .28s cubic-bezier(.2,.7,.2,1)}}' +
    // Rien n'arrive brut (Tanguy, 1/12) : pendant l'attente, « Papote est en train d'écrire… » à côté des trois points ;
    // une réponse (et le bonjour du début) s'écrit mot après mot, chaque mot en fondu. Le texte entier est dans la page
    // dès le départ, à sa taille finale : rien ne saute, et un lecteur d'écran le lit d'une traite.
    '.ps-attente i{font-style:normal;font-size:.95rem;color:#6b6678;margin-left:.3rem}' +
    '@media (prefers-reduced-motion:no-preference){.ps-mot{opacity:0;animation:ps-fondu .3s ease-out forwards}.ps-suite{opacity:0;animation:ps-fondu .3s ease-out forwards}}' +
    '.ps-idees{display:flex;flex-wrap:wrap;gap:.4rem}' +
    '.ps-idees button{border:1px solid var(--ps-indigo);background:var(--ps-doux);color:var(--ps-indigo-fonce);border-radius:999px;padding:.45rem .8rem;font:inherit;font-size:.95rem;cursor:pointer}' +
    '.ps-saisie{display:flex;gap:.5rem;padding:.75rem;background:var(--ps-carte);border-top:1px solid var(--ps-ligne)}' +
    '.ps-saisie textarea{flex:1;resize:none;border:1px solid var(--ps-ligne);border-radius:12px;padding:.6rem .7rem;font:inherit;font-size:1.05rem;color:var(--ps-texte);background:var(--ps-fond);max-height:7rem}' +
    '.ps-saisie button{border:0;border-radius:12px;background:var(--ps-indigo);color:#fff;font:inherit;font-weight:700;padding:0 1rem;cursor:pointer}' +
    '.ps-saisie button:disabled{opacity:.5;cursor:default}' +
    // Jamais de bouton pendant un chargement (Tanguy, 1/12) : « Envoyer » s'efface tant que Papote écrit, puis revient.
    '.ps-saisie button{transition:opacity .2s ease-out}.ps-saisie.ps-attend button{opacity:0;pointer-events:none}' +
    '.ps-rappel{align-self:stretch;display:flex;flex-direction:column;gap:.5rem;background:var(--ps-carte);border:1px solid var(--ps-indigo);border-radius:14px;padding:.8rem}' +
    '.ps-rappel label{font-size:.95rem;color:var(--ps-gris);display:flex;flex-direction:column;gap:.25rem}' +
    '.ps-rappel input{border:1px solid var(--ps-ligne);border-radius:10px;padding:.55rem .7rem;font:inherit;font-size:1.05rem;color:var(--ps-texte);background:var(--ps-fond)}' +
    '.ps-rappel button{border:0;border-radius:12px;background:var(--ps-indigo);color:#fff;font:inherit;font-weight:700;padding:.7rem;cursor:pointer}' +
    '.ps-rappel button:disabled{opacity:.5;cursor:default}' +
    '.ps-rappel button.ps-envoi{opacity:.85;display:flex;align-items:center;justify-content:center;gap:.5rem}' +
    '.ps-rappel button.ps-envoi::before{content:"";width:1rem;height:1rem;border-radius:50%;border:2px solid rgba(255,255,255,.45);border-top-color:#fff;animation:ps-tourne .8s linear infinite}' +
    '@keyframes ps-tourne{to{transform:rotate(360deg)}}' +
    '.ps-rappel .ps-case{flex-direction:row;align-items:flex-start;gap:.6rem;color:var(--ps-texte);background:var(--ps-doux);border-radius:10px;padding:.6rem .7rem;cursor:pointer}' +
    '.ps-case b{color:var(--ps-indigo-fonce)}' +
    '.ps-case small{display:block;color:var(--ps-gris);font-size:.85rem;margin-top:.15rem}' +
    '.ps-rappel .ps-case input{margin:.2rem 0 0;width:1.2rem;height:1.2rem;flex:none;accent-color:var(--ps-indigo)}' +
    '.ps-mention{font-size:.8rem;color:var(--ps-gris);margin:0}' +
    '.ps-panneau .ps-fin{display:block;margin:.4rem auto 0;border:0;border-radius:12px;background:var(--ps-indigo);color:#fff;font:inherit;font-weight:700;padding:.7rem 1.2rem;cursor:pointer}' +
    '.ps-erreur{color:#b91c1c;font-size:.95rem}' +
    '.ps-note{font-size:.8rem;color:var(--ps-gris);text-align:center;padding:0 .75rem .6rem;background:var(--ps-carte)}' +
    '.ps-aller{align-self:flex-start;display:inline-block;border:0;background:var(--ps-indigo);color:#fff;border-radius:999px;padding:.6rem 1rem;font:inherit;font-weight:700;text-decoration:none;cursor:pointer;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.ps-aller:hover{background:var(--ps-indigo-fonce)}' +
    '.ps-panneau a.ps-aller:focus-visible{outline:3px solid #4338ca;outline-offset:2px}' +
    '.ps-lien{border:0;background:none;padding:0;margin:0;font:inherit;color:inherit;text-decoration:underline;cursor:pointer}' +
    // Discret (Tanguy, 1/12) : un petit lien gris sous la réponse, pas un bouton qui saute aux yeux dès la première question.
    '.ps-rappeler{align-self:flex-start;border:0;background:none;color:var(--ps-gris);border-radius:8px;min-height:40px;padding:0 .2rem;font:inherit;font-size:.9rem;text-decoration:underline;text-underline-offset:3px;cursor:pointer}' +
    '@media (max-width:600px){.ps-panneau{width:100vw;height:100vh;height:100dvh;left:0;right:0;bottom:0;border-radius:0;max-height:none}}';

  var historique = [];
  try { historique = JSON.parse(sessionStorage.getItem(CLE)) || []; } catch (e) { historique = []; }
  // Arrivée depuis le site par « Dans l'appli » : la conversation suit, et l'écran demandé attend la connexion
  // (un lien de connexion reçu par e-mail peut rouvrir l'appli dans un autre onglet : d'où localStorage, 30 minutes).
  var suite = PAGE === 'appli' ? lireSuite() : null;
  if (suite) {
    if (suite.messages.length) {
      historique = suite.messages;
      try { sessionStorage.setItem(CLE, JSON.stringify(historique)); } catch (e) { /* navigation privée */ }
    }
    try {
      if (suite.ecran) localStorage.setItem(CLE_SUITE, JSON.stringify({ ecran: suite.ecran, messages: suite.messages, le: Date.now() }));
    } catch (e) { /* navigation privée */ }
  }
  function ecranEnAttente() {
    try {
      var s = JSON.parse(localStorage.getItem(CLE_SUITE));
      if (s && Date.now() - s.le < SUITE_MINUTES * 60000 && Object.prototype.hasOwnProperty.call(ECRANS, s.ecran)) return s;
      if (s) localStorage.removeItem(CLE_SUITE);
    } catch (e) { /* rien */ }
    return null;
  }
  // Coordonnées demandées à la première ouverture sur le site (pas dans l'appli : déjà clients).
  var contact = null;
  try { contact = JSON.parse(localStorage.getItem(CLE_CONTACT)); } catch (e) { contact = null; }

  // Dans l'appli famille, la personne est connectée : la bulle envoie son jeton de connexion et la famille ouverte,
  // pour que l'assistant voie l'état de SON compte (tablette, abonnement, colis), en lecture seule (fiche-chat.js).
  // L'appli expose window.papoteJeton() (promesse du jeton, ou null) et window.papoteFamille() (identifiant de la
  // famille, ou null). Sans elles (site, ancienne appli) ou après 3 s sans jeton : question envoyée sans, comme avant.
  function entetesCompte() {
    var vide = { entetes: { 'Content-Type': 'application/json' }, famille: null };
    try {
      if (typeof window.papoteJeton !== 'function' || typeof window.papoteFamille !== 'function') return Promise.resolve(vide);
      var famille = window.papoteFamille();
      if (!famille) return Promise.resolve(vide);
      var delai = new Promise(function (ok) { setTimeout(function () { ok(null); }, 3000); });
      return Promise.race([Promise.resolve(window.papoteJeton()), delai]).then(function (jeton) {
        if (!jeton || typeof jeton !== 'string') return vide;
        return { entetes: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + jeton }, famille: String(famille) };
      }, function () { return vide; });
    } catch (e) {
      return Promise.resolve(vide);
    }
  }

  function el(tag, cls, texte) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (texte) n.textContent = texte;
    return n;
  }

  function demarrer() {
    var style = el('style');
    style.textContent = css;
    document.head.appendChild(style);

    var bouton = el('button', 'ps-bouton');
    bouton.type = 'button';
    bouton.setAttribute('aria-expanded', 'false');
    bouton.setAttribute('aria-label', 'Une question sur Papote ? Ouvrir l\'assistance');
    bouton.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg><span>Une question ?</span>';

    var panneau = el('div', 'ps-panneau');
    panneau.setAttribute('role', 'dialog');
    panneau.setAttribute('aria-label', 'Assistance Papote');
    var tete = el('div', 'ps-tete');
    tete.appendChild(el('strong', '', PAGE === 'appli' ? 'Assistant Papote' : 'Une question sur Papote ?'));
    var fermer = el('button', '', '×');
    fermer.type = 'button';
    fermer.setAttribute('aria-label', 'Fermer');
    tete.appendChild(fermer);
    var fil = el('div', 'ps-fil');
    fil.setAttribute('aria-live', 'polite');
    var saisie = el('form', 'ps-saisie');
    var zone = el('textarea');
    zone.rows = 1;
    zone.maxLength = 1000;
    zone.placeholder = 'Écrivez votre question';
    zone.setAttribute('aria-label', 'Votre question');
    var envoyer = el('button', '', 'Envoyer');
    envoyer.type = 'submit';
    saisie.appendChild(zone);
    saisie.appendChild(envoyer);
    var note = el('div', 'ps-note', 'Réponses données par une IA. Si besoin, l\u2019équipe prend le relais.');
    panneau.appendChild(tete);
    panneau.appendChild(fil);
    panneau.appendChild(saisie);
    panneau.appendChild(note);
    document.body.appendChild(bouton);
    document.body.appendChild(panneau);

    // ecrit : le texte s'écrit mot après mot (réponse qui vient d'arriver, bonjour du début). Rend la bulle ;
    // bulle.psFin = durée de l'écriture en ms (0 sans écriture), pour faire suivre les boutons d'après.
    function ajouter(role, texte, cls, ecrit) {
      var bulle = el('div', 'ps-msg ' + (role === 'user' ? 'ps-moi' : 'ps-ia') + (cls ? ' ' + cls : ''));
      var mots = ecrit ? texte.split(/\s+/).filter(Boolean).length : 0;
      // 45 ms par mot, 1,6 s au plus pour une longue réponse.
      var pas = mots ? Math.min(45, 1600 / mots) : 0;
      var n = 0;
      var poser = function (morceau) {
        if (!ecrit) { bulle.appendChild(document.createTextNode(morceau)); return; }
        morceau.split(/(\s+)/).forEach(function (m) {
          if (!m) return;
          if (/^\s+$/.test(m)) { bulle.appendChild(document.createTextNode(m)); return; }
          var mot = el('span', 'ps-mot', m);
          mot.style.animationDelay = Math.round(150 + pas * n++) + 'ms';
          bulle.appendChild(mot);
        });
      };
      // Texte brut, puis l'e-mail de support rendu cliquable.
      texte.split(EMAIL).forEach(function (morceau, i) {
        if (i) {
          var a = el('a', ecrit ? 'ps-mot' : '', EMAIL);
          a.href = 'mailto:' + EMAIL;
          if (ecrit) a.style.animationDelay = Math.round(150 + pas * n++) + 'ms';
          bulle.appendChild(a);
        }
        poser(morceau);
      });
      bulle.psFin = ecrit ? Math.round(150 + pas * n) : 0;
      fil.appendChild(bulle);
      fil.scrollTop = fil.scrollHeight;
      return bulle;
    }

    // Bulle d'attente : trois points qui montent et descendent, et « Papote est en train d'écrire… » (Tanguy, 28/10 et 1/12).
    function enTrainDEcrire() {
      var attente = ajouter('assistant', '', 'ps-attente');
      attente.setAttribute('role', 'status');
      attente.setAttribute('aria-label', 'Papote est en train d’écrire');
      for (var i = 0; i < 3; i++) attente.appendChild(el('span'));
      attente.appendChild(el('i', '', 'Papote est en train d’écrire…'));
      fil.scrollTop = fil.scrollHeight;
      return attente;
    }

    function champ(texte, type, auto, max, valeur) {
      var l = el('label', '', texte);
      var i = el('input');
      i.type = type;
      i.autocomplete = auto;
      i.maxLength = max;
      if (valeur) i.value = valeur;
      l.appendChild(i);
      return { label: l, input: i };
    }

    // « Être rappelé par Tanguy » : prénom, nom, téléphone, e-mail et l'accord (case jamais pré-cochée)
    // pour recevoir les nouvelles de Papote. La fiche rejoint les contacts, puis la demande part avec la conversation.
    function proposerRappel() {
      var ancien = fil.querySelector('.ps-rappel');
      if (ancien) ancien.remove();
      var form = el('form', 'ps-rappel');
      form.noValidate = true;
      var c = contact || {};
      var prenom = champ('Votre prénom', 'text', 'given-name', 60, c.prenom);
      var nom = champ('Votre nom', 'text', 'family-name', 60, c.nom);
      var tel = champ('Votre téléphone', 'tel', 'tel', 30, c.telephone);
      var mel = champ('Votre e-mail', 'email', 'email', 120, c.email);
      var lCase = el('label', 'ps-case');
      var accord = el('input');
      accord.type = 'checkbox';
      lCase.appendChild(accord);
      var texteCase = el('span');
      texteCase.appendChild(el('b', '', 'Oui, je veux les bons plans Papote'));
      texteCase.appendChild(document.createTextNode(' : offres, nouveautés et idées pour garder le lien avec vos proches, par e-mail.'));
      texteCase.appendChild(el('small', '', 'Pas de spam. Désinscription en un clic.'));
      lCase.appendChild(texteCase);
      var mention = el('p', 'ps-mention', 'Vos coordonnées servent à vous répondre et à vous recontacter si besoin. ');
      var lien = el('a', '', 'Confidentialité');
      lien.href = 'https://mapapote.fr/confidentialite.html';
      lien.target = '_blank';
      lien.rel = 'noopener';
      lien.style.textDecoration = 'underline';
      mention.appendChild(lien);
      var erreur = el('div', 'ps-erreur');
      var go = el('button', '', 'Être rappelé');
      go.type = 'submit';
      [prenom.label, nom.label, tel.label, mel.label, lCase, mention, erreur, go].forEach(function (n) { form.appendChild(n); });
      var poster = function (corps) {
        return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps), signal: limite(30000) })
          .then(function (r) { return r.json().then(function (d) { return r.ok && d.ok ? d : Promise.reject(d); }); });
      };
      // Le message d'erreur s'efface dès qu'on corrige un champ (banc utilisateurs du 30/11 : « Indiquez votre adresse
      // e-mail » restait affiché une fois l'e-mail tapé, la personne croyait que ça ne marchait pas).
      [prenom, nom, tel, mel].forEach(function (c) { c.input.addEventListener('input', function () { erreur.textContent = ''; }); });
      form.onsubmit = function (e) {
        e.preventDefault();
        var v = { prenom: prenom.input.value.trim(), nom: nom.input.value.trim(), telephone: tel.input.value.trim(), email: mel.input.value.trim() };
        var manque = !v.prenom ? [prenom, 'Indiquez votre prénom.'] : !v.nom ? [nom, 'Indiquez votre nom.']
          : v.telephone.replace(/\D/g, '').length < 9 ? [tel, 'Indiquez votre numéro de téléphone.']
          : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email) ? [mel, 'Indiquez votre adresse e-mail.'] : null;
        if (manque) {
          erreur.textContent = manque[1];
          manque[0].input.focus();
          return;
        }
        erreur.textContent = '';
        // Le bouton dit ce qu'il fait pendant l'envoi (Tanguy, 2/11 : un signe à chaque attente de plus de 0,25 s).
        go.disabled = true;
        go.classList.add('ps-envoi');
        go.textContent = 'Envoi…';
        var conversation = historique.slice(-12);
        while (conversation.length && conversation[conversation.length - 1].role !== 'user') conversation.pop();
        poster({ inscription: { prenom: v.prenom, nom: v.nom, telephone: v.telephone, email: v.email, marketing: accord.checked } })
          .then(function () {
            contact = v;
            try { localStorage.setItem(CLE_CONTACT, JSON.stringify(v)); } catch (e) { /* navigation privée */ }
            return poster({ messages: conversation, contact: { nom: v.prenom + ' ' + v.nom, telephone: v.telephone, email: v.email } });
          })
          .then(function () {
            form.remove();
            var merci = 'Merci ! Votre demande est bien arrivée, nous vous recontactons très vite.';
            historique.push({ role: 'user', content: '(Demande de rappel envoyée)' });
            historique.push({ role: 'assistant', content: merci });
            sauver();
            ajouter('assistant', merci);
            var fin = el('button', 'ps-fin', 'Fermer le chat');
            fin.type = 'button';
            fin.onclick = function () { historique = []; sauver(); ouvrir(false); };
            fil.appendChild(fin);
            fil.scrollTop = fil.scrollHeight;
            fin.focus();
          })
          .catch(function (d) {
            go.disabled = false;
            go.classList.remove('ps-envoi');
            go.textContent = 'Réessayer';
            erreur.textContent = (d && d.erreur) || ('Envoi impossible. Écrivez-nous à ' + EMAIL + '.');
          });
      };
      fil.appendChild(form);
      fil.scrollTop = fil.scrollHeight;
      prenom.input.focus();
    }

    // Sur le site, après chaque réponse : le visiteur peut demander à être rappelé.
    function boutonRappel() {
      var ancien = fil.querySelector('.ps-rappeler');
      if (ancien) ancien.remove();
      if (PAGE !== 'site') return;
      var b = el('button', 'ps-rappeler', 'Être rappelé');
      b.type = 'button';
      b.onclick = function () { b.remove(); proposerRappel(); };
      fil.appendChild(b);
      fil.scrollTop = fil.scrollHeight;
    }

    function sauver() {
      try { sessionStorage.setItem(CLE, JSON.stringify(historique.slice(-20))); } catch (e) { /* navigation privée */ }
    }

    var BONJOUR_MS = 700; // le bonjour s'écrit lui aussi : un court « en train d'écrire », puis le texte mot après mot
    var bonjourVu = false; // une fois par page : rouvrir la fenêtre ne rejoue pas l'arrivée
    var tour = 0;
    var bonjourEnRoute = false;
    function afficher() {
      fil.textContent = '';
      var ceTour = ++tour;
      var doux = !historique.length && !bonjourVu && window.matchMedia && matchMedia('(prefers-reduced-motion: no-preference)').matches;
      if (doux) {
        bonjourVu = true;
        bonjourEnRoute = true;
        saisie.classList.add('ps-attend');
        enTrainDEcrire();
        setTimeout(function () { if (ceTour === tour && bonjourEnRoute) contenu(true); }, BONJOUR_MS);
        return;
      }
      contenu(false);
    }
    function contenu(ecrit) {
      bonjourEnRoute = false;
      saisie.classList.remove('ps-attend');
      fil.textContent = '';
      var bonjour = ajouter('assistant', PAGE === 'appli' ? 'Bonjour ! Une question sur la tablette ou l’appli ? Je vous réponds tout de suite.' : 'Bonjour ! Je réponds à vos questions sur Papote : la tablette, les tarifs, l’installation ou l’appli famille.', '', ecrit);
      if (!historique.length) {
        var idees = el('div', 'ps-idees' + (ecrit ? ' ps-suite' : ''));
        if (ecrit) idees.style.animationDelay = bonjour.psFin + 'ms';
        SUGGESTIONS.forEach(function (q) {
          var b = el('button', '', q);
          b.type = 'button';
          b.onclick = function () { poser(q); };
          idees.appendChild(b);
        });
        fil.appendChild(idees);
      }
      historique.forEach(function (m) { ajouter(m.role, m.content); });
      var dernier = historique[historique.length - 1];
      if (dernier && dernier.contact && declarationPossible()) proposerDeclaration();
    }

    // Appli à jour (jeton exposé) et chat-declaration.js chargé : demande guidée ; sinon l'ancien « Être rappelé ».
    function declarationPossible() { return PAGE === 'appli' && window.PapoteDeclaration && window.papoteJeton; }
    function proposerDeclaration() {
      window.PapoteDeclaration.proposer({
        fil: fil, ajouter: ajouter, sauver: sauver,
        historique: function () { return historique; },
        fermer: function () { historique = []; sauver(); ouvrir(false); },
      });
    }

    // Un bouton par action proposée, sous la dernière réponse seulement.
    function boutonsAller(actions) {
      (Array.isArray(actions) ? actions : []).slice(0, 2).forEach(function (nom) {
        var b;
        if (PAGE === 'appli') {
          if (!Object.prototype.hasOwnProperty.call(ECRANS, nom) || typeof window.papoteAller !== 'function') return;
          b = el('button', 'ps-aller', ECRANS[nom]);
          b.type = 'button';
          b.onclick = function () {
            if (b.disabled) return; // double clic : un seul appel
            b.disabled = true;
            var fait = false;
            try { fait = window.papoteAller(nom) === true; } catch (e) { fait = false; }
            // L'écran est ouvert derrière : on replie la bulle pour le montrer. Sinon le bouton disparaît.
            if (fait) ouvrir(false); else b.remove();
          };
        } else if (Object.prototype.hasOwnProperty.call(LIENS, nom)) {
          b = el('a', 'ps-aller', LIENS[nom][0]);
          b.href = LIENS[nom][1];
        } else if (Object.prototype.hasOwnProperty.call(ECRANS, nom)) {
          // Écran de l'appli proposé depuis le site : l'appli s'ouvre au bon endroit, avec la conversation.
          b = el('a', 'ps-aller', 'Dans l’appli : ' + ECRANS[nom].replace(/^(Ouvrir|Voir) /, ''));
          b.href = lienAppli(nom, historique);
        } else return;
        fil.appendChild(b);
      });
      fil.scrollTop = fil.scrollHeight;
    }

    var depart = null; // animation de la fenêtre qui se referme, s'il y en a une en cours
    function ouvrir(oui) {
      var etait = panneau.classList.contains('ps-ouvert');
      if (depart) { var d = depart; depart = null; d.cancel(); panneau.classList.remove('ps-ferme'); }
      panneau.classList.toggle('ps-ouvert', oui);
      bouton.setAttribute('aria-expanded', String(oui));
      if (oui) { bouton.style.display = 'none'; afficher(); zone.focus(); return; }
      var finir = function () { bouton.style.display = ''; bouton.focus(); };
      // Fermeture en douceur (24/11) : la fenêtre est déjà « fermée » pour tout le reste (ps-ouvert retiré) ; elle
      // reste seulement dessinée 0,2 s, le temps de repartir comme elle est venue. Puis la bulle revient.
      if (!etait || !panneau.animate || !window.matchMedia || !matchMedia('(prefers-reduced-motion: no-preference)').matches) { finir(); return; }
      var plein = matchMedia('(max-width:600px)').matches;
      panneau.classList.add('ps-ferme');
      var a = depart = panneau.animate(plein
        ? [{ transform: 'none' }, { transform: 'translateY(100%)' }]
        : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(8px)' }], { duration: plein ? 200 : 160, easing: 'ease-in' });
      a.onfinish = function () { if (depart !== a) return; depart = null; panneau.classList.remove('ps-ferme'); finir(); };
    }

    // Aucune attente sans fin (passe réseau du 04/12) : sur une connexion qui ne répond plus, la demande est abandonnée
    // au bout de `ms` et l'écran passe à son message habituel, au lieu de tourner jusqu'à la limite du navigateur.
    function limite(ms) { if (!window.AbortController) return undefined; var c = new AbortController(); setTimeout(function () { c.abort(); }, ms); return c.signal; }

    function poser(question) {
      question = question.trim();
      // « Envoyer » touché sans rien d'écrit : le champ prend la main (le clavier s'ouvre), au lieu d'un toucher sans effet.
      if (!question) { if (!envoyer.disabled) zone.focus(); return; }
      if (envoyer.disabled) return;
      if (bonjourEnRoute) contenu(false); // question partie avant la fin du bonjour : il est là d'un coup, la question dessous
      var idees = fil.querySelector('.ps-idees');
      if (idees) idees.remove();
      ['.ps-rappel', '.ps-rappeler', '.ps-decl'].forEach(function (c) { var n = fil.querySelector(c); if (n) n.remove(); });
      Array.prototype.forEach.call(fil.querySelectorAll('.ps-aller'), function (n) { n.remove(); });
      historique.push({ role: 'user', content: question });
      sauver(); // gardée tout de suite : page rechargée pendant l'attente, la question est encore dans la conversation
      ajouter('user', question);
      zone.value = '';
      envoyer.disabled = true;
      saisie.classList.add('ps-attend');
      // Bulle « … » : trois points qui montent et descendent tant que la réponse se prépare (quelques secondes),
      // comme dans une messagerie ; sans texte, pour qu'on voie qu'il se passe quelque chose (Tanguy, 28/10).
      var attente = enTrainDEcrire();
      var corps = { messages: historique.slice(-12), page: PAGE, declaration: !!window.PapoteDeclaration };
      // Appli ouverte depuis l'écran d'accueil : les étapes données par le chat (autorisations, installation) ne sont
      // pas les mêmes que dans le navigateur. Le navigateur lui-même est lu par le serveur dans la demande.
      try {
        if (navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches) corps.installee = true;
      } catch (e) { /* vieux navigateur */ }
      entetesCompte()
        .then(function (compte) {
          if (compte.famille) corps.famille = compte.famille;
          // Le serveur répond en 60 s au plus : au-delà, la connexion ne répond plus, les trois points ne restent pas.
          var demander = function () { return fetch(API, { method: 'POST', headers: compte.entetes, body: JSON.stringify(corps), signal: limite(65000) }); };
          // Téléphone passé sur une autre appli (ou verrouillé) pendant l'attente : il coupe la demande. Ce n'est pas
          // une panne : un nouvel essai, un seul, quand la personne revient, au lieu de « Je suis indisponible ».
          var cachee = document.visibilityState === 'hidden';
          var noter = function () { if (document.visibilityState === 'hidden') cachee = true; };
          document.addEventListener('visibilitychange', noter);
          var fin = function () { document.removeEventListener('visibilitychange', noter); };
          return demander().then(function (r) { fin(); return r; }, function (e) {
            fin();
            if (!cachee) throw e;
            return new Promise(function (ok) {
              var retour = function () {
                if (document.visibilityState !== 'visible') return;
                document.removeEventListener('visibilitychange', retour);
                ok();
              };
              document.addEventListener('visibilitychange', retour);
              retour();
            }).then(demander);
          });
        })
        // Réponse illisible du serveur : « indisponible ». Pas de réponse du tout (connexion coupée ou qui ne répond
        // plus) : on dit que c'est la connexion (Tanguy, 04/12).
        .then(function (r) { return r.json().catch(function () { return {}; }); })
        .catch(function () { return { coupure: true }; })
        .then(function (d) {
          attente.remove();
          var reponse = d.reponse || (d.coupure ? 'Je n\'arrive pas à vous répondre, la connexion semble coupée. Réessayez dans un instant.'
            : 'Je suis indisponible pour le moment. Écrivez-nous à ' + EMAIL + '.');
          historique.push(d.contact && declarationPossible() ? { role: 'assistant', content: reponse, contact: true } : { role: 'assistant', content: reponse });
          var bulle = ajouter('assistant', reponse, '', true);
          sauver();
          envoyer.disabled = false;
          saisie.classList.remove('ps-attend');
          boutonsAller(d.actions);
          if (d.contact) { if (declarationPossible()) proposerDeclaration(); else proposerRappel(); } else { boutonRappel(); zone.focus(); }
          // Les boutons proposés sous la réponse arrivent en fondu quand elle a fini de s'écrire, pas avant elle.
          for (var suite = bulle.nextElementSibling; suite; suite = suite.nextElementSibling) {
            suite.classList.add('ps-suite');
            suite.style.animationDelay = bulle.psFin + 'ms';
          }
        });
    }

    // Venu du site : sans écran demandé, la conversation se rouvre tout de suite. Avec un écran, on attend que
    // l'appli sache l'ouvrir (personne connectée), sans rien afficher par-dessus ; la conversation reste dans la bulle.
    if (suite && !suite.ecran && suite.messages.length) ouvrir(true);
    (function attendreEcran(essais) {
      var s = ecranEnAttente();
      if (!s) return;
      var fait = false;
      try { fait = typeof window.papoteAller === 'function' && window.papoteAller(s.ecran) === true; } catch (e) { fait = false; }
      if (fait) {
        try { localStorage.removeItem(CLE_SUITE); } catch (e) { /* rien */ }
        // Autre onglet (lien de connexion reçu par e-mail) : la conversation suit aussi.
        if (!historique.length && s.messages && s.messages.length) { historique = s.messages; sauver(); }
        return;
      }
      if (essais < 900) setTimeout(function () { attendreEcran(essais + 1); }, 1000);
    })(0);

    bouton.onclick = function () { ouvrir(true); };
    // Les « Une question ? » des pages ouvrent le chat (plus de lien vers l'e-mail) : tout élément data-ouvrir-chat.
    document.addEventListener('click', function (e) {
      var cible = e.target && e.target.closest ? e.target.closest('[data-ouvrir-chat]') : null;
      if (!cible) return;
      e.preventDefault();
      ouvrir(true);
    });
    // Lien « poser ma question » des e-mails (mapapote.fr/#aide) : le chat s'ouvre d'emblée.
    if (/(^|[#&])aide(&|$)/.test(location.hash || '')) ouvrir(true);
    // L'appli peut ouvrir le chat avec une demande déjà envoyée (« Besoin d'aide ? », Tanguy, 24/11) : la personne
    // n'a pas à retaper ce qu'elle vient de voir. La même demande n'est pas posée deux fois de suite.
    window.papoteChat = { ouvrir: function (question) {
      ouvrir(true);
      if (typeof question !== 'string' || !question.trim()) return;
      var dernierePosee = null;
      for (var i = historique.length - 1; i >= 0; i--) if (historique[i].role === 'user') { dernierePosee = historique[i].content; break; }
      if (dernierePosee !== question.trim()) poser(question.slice(0, 300));
    } };
    fermer.onclick = function () { ouvrir(false); };
    panneau.addEventListener('keydown', function (e) { if (e.key === 'Escape') ouvrir(false); });
    saisie.onsubmit = function (e) { e.preventDefault(); poser(zone.value); };
    zone.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); poser(zone.value); }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
  else demarrer();
})();
