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
  // Image jointe (capture d'écran, photo) : réduite ici à 1 568 px de côté au plus, puis envoyée avec la question
  // seulement ; la conversation gardée n'en garde qu'une vignette. Le serveur lit la mention au début du message.
  var MENTION_IMAGE = '(image jointe)';
  var IMAGE_COTE = 1568, VIGNETTE_COTE = 240;
  var SUGGESTIONS = PAGE === 'appli' ? ['La tablette ne répond plus', 'Comment inviter un proche ?', 'Régler le volume de la tablette'] : ['Combien ça coûte ?', 'Faut-il une box internet ?', 'Comment se passe l’installation ?'];

  // Boutons que l'assistant peut proposer sous sa réponse (le serveur renvoie actions: ['depanner']).
  // Sur le site : de simples liens. Dans l'appli : l'appli déclare window.papoteAller(nom), qui ouvre
  // l'écran et rend true ; sans elle (ancienne version de l'appli), aucun bouton n'est affiché.
  // Aucun bouton n'agit à la place de la personne : il ouvre l'écran, c'est elle qui appuie ensuite.
  // Tanguy, 23/12 : le bouton dit ce qu'il fait (« Redémarrer la tablette », « Régler la météo »), pas « Ouvrir … ».
  var ECRANS = {
    redemarrer: 'Redémarrer la tablette', depanner: 'Ouvrir « Dépanner la tablette »', abonnement: 'Ouvrir mon abonnement',
    wifi: 'Régler le Wi-Fi', inviter: 'Inviter un proche', membres: 'Voir les membres', numero: 'Enregistrer son numéro', volumes: 'Régler les volumes',
    sonnerie: 'Choisir la sonnerie', lecture: 'Régler la lecture à voix haute', camera: 'Vérifier la caméra',
    qualite: 'Régler la qualité des appels', nuit: 'Régler la nuit', accueil: 'Choisir l’écran d’accueil',
    defilement: 'Régler le défilement des photos', meteo: 'Régler la météo', jeux: 'Régler les jeux',
    sos: 'Régler l’ordre d’appel et le SOS', alerte: 'Régler l’alerte d’inactivité',
    options: 'Ouvrir les réglages de la tablette', notifications: 'Ouvrir les notifications', photos: 'Ouvrir les photos',
    messages: 'Ouvrir les messages', agenda: 'Ouvrir l’agenda', anniversaires: 'Ouvrir les anniversaires', profil: 'Ouvrir mon profil',
  };
  // Appli d'avant ces boutons précis (papoteAller ne les connaît pas) : l'écran qui les contient.
  var REPLI = { numero: 'membres', redemarrer: 'depanner', sonnerie: 'options', lecture: 'options', camera: 'options', qualite: 'options',
    accueil: 'options', defilement: 'options', meteo: 'options', jeux: 'options', sos: 'options', alerte: 'options' };
  var LIENS = {
    // « Être prévenu » quand toutes les tablettes sont parties (le serveur choisit entre les deux d'après le stock, 10/12).
    commander: ['Commander', 'commande.html'], prevenir: ['Être prévenu', '/?complet=1#prevenir'], resilier: ['Ouvrir la page pour résilier', 'resilier.html'],
    cgv: ['Lire les conditions de vente', 'cgv.html'], confidentialite: ['Lire la page de confidentialité', 'confidentialite.html'],
    appli: ['Ouvrir l’appli famille', 'https://app.mapapote.fr/'],
  };
  // Du site vers l'appli : le bouton « Dans l'appli » ouvre app.mapapote.fr avec, dans le fragment de l'adresse
  // (après #, jamais envoyé à un serveur), l'écran à ouvrir et les derniers messages. La bulle de l'appli les
  // reprend, efface le fragment, puis ouvre l'écran dès que la personne est connectée.
  var APPLI = 'https://app.mapapote.fr/';
  var CLE_SUITE = 'papote-support-suite';
  var SUITE_MINUTES = 30;
  function versBase64(texte) {
    return btoa(unescape(encodeURIComponent(texte))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function depuisBase64(code) {
    return decodeURIComponent(escape(atob(code.replace(/-/g, '+').replace(/_/g, '/'))));
  }
  // Seulement l'écran à ouvrir : n'importe qui peut écrire un lien, la conversation n'y voyage donc jamais.
  function lienAppli(nom) {
    return APPLI + '#chat=' + versBase64(JSON.stringify({ a: nom }));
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
      return Object.prototype.hasOwnProperty.call(ECRANS, d.a) ? { ecran: d.a } : null;
    } catch (e) { return null; }
  }

  var css = '' +
    '.ps-bouton,.ps-panneau{--ps-fond:#fdfaf5;--ps-carte:#fff;--ps-texte:#24212f;--ps-gris:#5f5a6b;--ps-ligne:#e9e1d4;--ps-indigo:#4f46e5;--ps-indigo-fonce:#3730a3;--ps-doux:#e8e6fd;' +
    'font-family:"Atkinson Hyperlegible","Segoe UI",system-ui,sans-serif;position:fixed;z-index:2147483000;' + cote + ':20px;bottom:' + bas + 'px}' +
    '.ps-bouton{display:flex;align-items:center;gap:.5rem;border:0;border-radius:999px;background:var(--ps-indigo);color:#fff;font-family:inherit;font-weight:700;font-size:1.05rem;line-height:1;padding:.9rem 1.2rem;box-shadow:0 6px 20px rgba(36,33,47,.25);cursor:pointer}' +
    '.ps-bouton:hover{background:var(--ps-indigo-fonce)}' +
    // Téléphone, clavier ouvert : la bulle ne recouvre pas le champ en train d'être rempli.
    // Bulle posée sur un bouton ou un champ de la page (« Me prévenir », 09/12) : elle s'efface en fondu le temps
    // qu'on défile au-delà, pour que le doigt touche toujours ce qu'il voit. Elle part tout de suite (le doigt peut déjà
    // arriver) et revient en fondu (CI du 10/12 : encore à moitié visible sur « Me prévenir » pendant son fondu de départ).
    '.ps-bouton.ps-gene{opacity:0;visibility:hidden;pointer-events:none;transition:none}' +
    '@media (hover:none) and (pointer:coarse){body:has(:is(input:not([type=checkbox],[type=radio],[type=range],[type=file],[type=button],[type=submit]),textarea):focus) .ps-bouton{display:none}}' +
    '.ps-bouton:focus-visible,.ps-panneau button:focus-visible,.ps-panneau textarea:focus-visible{outline:3px solid #4338ca;outline-offset:2px}' +
    '.ps-panneau{width:min(380px,calc(100vw - 32px));height:min(560px,calc(100vh - ' + (bas + 40) + 'px));display:none;flex-direction:column;background:var(--ps-fond);color:var(--ps-texte);border:1px solid var(--ps-ligne);border-radius:18px;box-shadow:0 12px 40px rgba(36,33,47,.28);overflow:hidden}' +
    '.ps-panneau.ps-ouvert{display:flex}' +
    '.ps-tete{display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding:.9rem 1rem;background:var(--ps-carte);border-bottom:1px solid var(--ps-ligne)}' +
    '.ps-tete strong{font:700 1.15rem/1.2 "Bricolage Grotesque","Segoe UI",system-ui,sans-serif}' +
    '.ps-tete button{border:0;background:none;color:var(--ps-gris);font-size:1.6rem;line-height:1;cursor:pointer;min-width:44px;min-height:44px;padding:.2rem .5rem;border-radius:8px}' +
    '.ps-fil{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:1rem;display:flex;flex-direction:column;gap:.6rem}' +
    // Un bouton (« Dans l'appli : … », overflow:hidden) se laissait écraser par le fil quand il déborde : moitié de
    // bouton, texte coupé (iPhone, 19/11). Aucun élément du fil ne rétrécit.
    '.ps-fil>*{flex-shrink:0}' +
    '.ps-msg{max-width:85%;padding:.7rem .9rem;border-radius:14px;font-size:1.05rem;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere}' +
    '.ps-msg a{color:inherit}.ps-ia a{color:var(--ps-indigo-fonce);font-weight:700}' +
    // La réponse prend la place des trois points (07/12) : même bulle, elle ne « saute » pas en arrivant.
    '.ps-msg.ps-sur-place{animation:none}' +
    '.ps-ia{align-self:flex-start;background:var(--ps-carte);border:1px solid var(--ps-ligne)}' +
    '.ps-moi{align-self:flex-end;background:var(--ps-indigo);color:#fff}' +
    '.ps-ia.ps-grandit{position:relative;isolation:isolate;background:none;border-color:transparent}.ps-grandit::before{content:"";position:absolute;z-index:-1;inset:-1px;bottom:var(--ps-reste,-1px);background:var(--ps-carte);border:1px solid var(--ps-ligne);border-radius:14px;transition:bottom .22s ease-out}' +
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
    '@keyframes ps-eclaire{0%,100%{border-color:var(--ps-ligne);box-shadow:none}35%{border-color:var(--ps-indigo);box-shadow:0 0 0 3px var(--ps-doux)}}' +
    '.ps-saisie textarea::placeholder{color:#67616f;opacity:1}' +
    '.ps-saisie textarea.ps-vide{animation:ps-eclaire .7s ease-out}' +
    '@keyframes ps-fondu{from{opacity:0}to{opacity:1}}' +
    '@media (prefers-reduced-motion:no-preference){.ps-panneau.ps-ouvert{animation:ps-monte .22s cubic-bezier(.2,.7,.2,1)}.ps-msg,.ps-rappel{animation:ps-monte .25s ease-out}.ps-saisie{animation:ps-fondu .2s ease-out}.ps-bouton{animation:ps-fondu .2s ease-out;transition:background-color .15s,scale .1s,opacity .2s,visibility .2s}.ps-bouton:active,.ps-panneau button:not(:disabled):active,.ps-panneau .ps-aller:active{scale:.96}}' +
    '@media (prefers-reduced-motion:no-preference) and (max-width:600px){.ps-panneau.ps-ouvert{animation:ps-glisse .28s cubic-bezier(.2,.7,.2,1)}}' +
    // Rien n'arrive brut (Tanguy, 1/12) : une réponse s'écrit mot après mot, chaque mot en fondu. Le texte entier est
    // dans la page dès le départ, à sa taille finale : rien ne saute, et un lecteur d'écran le lit d'une traite.
    // Étapes de l'attente (Tanguy, 21/12) : une ligne en gras avec les trois points, qui dit ce que Papote fait ; elle
    // suit ce que le serveur fait vraiment (tablette interrogée, réponse commencée).
    '.ps-attente.ps-liste{display:block;min-height:0;padding:.8rem 1rem}' +
    '.ps-etapes{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:.45rem}' +
    '.ps-etapes li{display:flex;align-items:center;gap:.55rem;font-size:.95rem;line-height:1.3;color:#8a8496}' +
    '.ps-etapes li.ps-encours{color:#2b2735}.ps-etapes strong{font-weight:600}' +
    '.ps-patience{display:block;margin-top:.4rem;font-size:.9rem;line-height:1.35;color:#6b6678;white-space:normal}' +
    '@media (prefers-reduced-motion:no-preference){.ps-patience{animation:ps-fondu .4s ease-out}}' +
    '.ps-etapes em{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:.2rem;width:1.15rem;font-style:normal}' +
    '.ps-attente .ps-etapes em span{width:.3rem;height:.3rem}' +
    '@media (prefers-reduced-motion:no-preference){.ps-mot{opacity:0;animation:ps-fondu .3s ease-out forwards}.ps-suite{opacity:0;animation:ps-fondu .3s ease-out forwards}}' +
    '.ps-accord{display:flex;flex-direction:column;align-items:stretch;gap:.6rem;border:1px solid var(--ps-indigo);border-radius:16px;padding:.9rem 1rem}.ps-accord p{margin:0;font-size:.95rem;line-height:1.45}.ps-accord a{color:inherit;text-decoration:underline}.ps-accord .ps-aller{margin:0;align-self:stretch;max-width:none;justify-content:center;text-align:center}' +
    '.ps-idees{display:flex;flex-wrap:wrap;gap:.4rem}' +
    '.ps-idees button{border:1px solid var(--ps-indigo);background:var(--ps-doux);color:var(--ps-indigo-fonce);border-radius:999px;padding:.45rem .8rem;font:inherit;font-size:.95rem;cursor:pointer}' +
    // Ligne fixe « Une remarque ou une idée ? » au-dessus du champ (appli seulement, Tanguy 16/12) : toujours visible,
    // repliée seulement quand le clavier est ouvert et que la place manque (ps-serre).
    '.ps-remarque{display:flex;align-items:center;gap:.55rem;width:100%;min-height:44px;margin:0;border:0;border-top:1px solid var(--ps-ligne);background:var(--ps-doux);color:var(--ps-indigo-fonce);font:inherit;font-size:.95rem;font-weight:700;line-height:1.3;text-align:left;padding:.55rem 1rem;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}' +
    '.ps-remarque svg{flex:none;color:var(--ps-indigo)}.ps-remarque[hidden]{display:none}.ps-remarque:active{background:var(--ps-carte)}' +
    '.ps-panneau.ps-serre .ps-remarque{display:none}' +
    // Image jointe (20/12) : petit rond « image » à gauche du champ, aperçu au-dessus avec sa croix, vignette dans la
    // bulle de la question.
    '.ps-panneau .ps-saisie button.ps-joindre,.ps-panneau .ps-saisie.ps-attend button.ps-joindre{order:-1;background:var(--ps-doux);color:var(--ps-indigo-fonce);opacity:1;pointer-events:auto}' +
    '.ps-apercu{display:flex;align-items:center;gap:.7rem;padding:.6rem .75rem 0;background:var(--ps-carte);border-top:1px solid var(--ps-ligne)}' +
    '.ps-apercu[hidden]{display:none}.ps-apercu+.ps-saisie{border-top:0}' +
    '.ps-vignette{position:relative;width:3.6rem;height:3.6rem;flex:none;border-radius:10px;background:var(--ps-doux) center/cover no-repeat;border:1px solid var(--ps-ligne)}' +
    '.ps-vignette.ps-prepare::after{content:"";position:absolute;inset:0;margin:auto;width:1.2rem;height:1.2rem;border-radius:50%;border:2px solid var(--ps-doux);border-top-color:var(--ps-indigo);animation:ps-tourne .8s linear infinite}' +
    '.ps-apercu button{flex:none;border:1px solid var(--ps-indigo);background:var(--ps-doux);color:var(--ps-indigo-fonce);border-radius:999px;font:inherit;font-size:.95rem;font-weight:700;cursor:pointer;min-height:44px;padding:0 .9rem}' +
    '.ps-apercu span{flex:1;font-size:.95rem;color:var(--ps-gris);line-height:1.3}' +
    '.ps-apercu span b{display:block;color:var(--ps-texte)}.ps-apercu span.ps-rate b{color:#b91c1c}' +
    '.ps-msg img.ps-img{display:block;max-width:9rem;max-height:11rem;width:auto;height:auto;border-radius:10px;margin:.1rem 0 .4rem;background:#fff}.ps-msg.ps-seule img.ps-img{margin-bottom:.1rem}' +
    '.ps-saisie{display:flex;align-items:flex-end;gap:.5rem;padding:.75rem;background:var(--ps-carte);border-top:1px solid var(--ps-ligne)}' +
    '.ps-saisie textarea{flex:1;min-width:0;resize:none;border:1px solid var(--ps-ligne);border-radius:12px;padding:.6rem .7rem;font:inherit;font-size:1.05rem;line-height:1.4;color:var(--ps-texte);background:var(--ps-fond);max-height:8.2rem;transition:border-color .15s,box-shadow .15s}' +
    // Champ en cours : un liseré bleu doux, pas un double cadre foncé (07/12).
    '.ps-panneau .ps-saisie textarea:focus,.ps-panneau .ps-saisie textarea:focus-visible,.ps-panneau .ps-rappel input:focus{outline:0;border-color:var(--ps-indigo);box-shadow:0 0 0 3px var(--ps-doux)}' +
    // Une flèche ronde à la place du mot « Envoyer » (Tanguy, 07/12) : plus de place pour écrire.
    '.ps-saisie button{border:0;border-radius:50%;background:var(--ps-indigo);color:#fff;padding:0;width:2.85rem;height:2.85rem;flex:none;cursor:pointer;display:flex;align-items:center;justify-content:center}' +
    // Rien d'écrit : « Envoyer » est pâle ; il prend sa couleur dès la première lettre (07/12).
    '.ps-saisie:not(.ps-ecrit) button{opacity:.45}' +
    '.ps-saisie button:disabled{opacity:.5;cursor:default}' +
    // Pendant l'attente, « Envoyer » reste à sa place, pâle comme quand rien n'est écrit (Tanguy, 21/12 : il ne
    // disparaît plus, la ligne du bas ne bouge pas). Il reprend sa couleur dès que la personne écrit (elle se corrige).
    '.ps-saisie button{transition:opacity .2s ease-out}.ps-saisie.ps-attend:not(.ps-ecrit) button:not(.ps-joindre){pointer-events:none}' +
    '.ps-rappel{align-self:stretch;display:flex;flex-direction:column;gap:.5rem;background:var(--ps-carte);border:1px solid var(--ps-indigo);border-radius:14px;padding:.8rem}' +
    '.ps-r-tete{display:flex;align-items:center;justify-content:space-between;gap:.5rem}.ps-r-tete strong{font:700 1.05rem/1.3 "Bricolage Grotesque","Segoe UI",system-ui,sans-serif}' +
    '.ps-rappel .ps-r-tete button{background:none;color:var(--ps-gris);font-size:1.5rem;line-height:1;min-width:44px;min-height:44px;margin:-.5rem -.5rem -.4rem 0;padding:0;font-weight:400}' +
    '.ps-r-duo{display:flex;gap:.5rem}.ps-r-duo label{flex:1;min-width:0}.ps-rappel input{min-width:0;width:100%;box-sizing:border-box}' +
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
    // Messages (5/12) : le style commun du site. Champ manquant : ligne rouge en gras ; envoi raté : encadré rouge pâle,
    // première ligne en gras rouge, puis le texte en noir.
    '.ps-erreur{margin:0;color:#b91c1c;font-size:1rem;line-height:1.5;font-weight:700}.ps-erreur:empty{display:none}' +
    '.ps-erreur.ps-alerte{padding:.8rem 1rem;border-radius:14px;background:#fdecec;font-size:1.05rem}' +
    '.ps-alerte small{display:block;margin-top:.2rem;font-size:1rem;font-weight:400;color:var(--ps-texte)}' +
    '.ps-note{min-height:2.2rem;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;font-size:.8rem;color:var(--ps-gris);text-align:center;padding:0 .75rem .6rem;background:var(--ps-carte)}' +
    // « Nouvelle conversation » (07/12) : petit lien gris sous la mention, seulement quand il y a une conversation.
    '.ps-neuf::before{content:"·";margin:0 .1rem 0 .4rem}.ps-neuf[hidden]{display:none}.ps-neuf button{border:0;background:none;font:inherit;color:var(--ps-gris);text-decoration:underline;cursor:pointer;padding:.45rem .3rem;margin:-.3rem 0}.ps-neuf button.ps-oui{color:var(--ps-indigo-fonce);font-weight:700}' +
    '@media (max-width:360px){.ps-neuf::before{content:none}}' +
    // Ligne de date (07/12) : quand on retrouve une conversation d'un autre jour, on voit de quand elle date.
    '.ps-jour{align-self:center;font-size:.8rem;color:var(--ps-gris);padding:.2rem 0}' +
    '.ps-aller{align-self:flex-start;display:inline-block;border:0;background:var(--ps-indigo);color:#fff;border-radius:999px;padding:.6rem 1rem;font:inherit;font-weight:700;text-decoration:none;cursor:pointer;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.ps-aller.ps-ecrire{background:#fff;color:var(--ps-indigo);box-shadow:inset 0 0 0 2px var(--ps-indigo)}' +
    '.ps-aller:hover{background:var(--ps-indigo-fonce)}' +
    '.ps-aller.ps-ecrire:hover{background:#eef0ff}' +
    '.ps-panneau a.ps-aller:focus-visible{outline:3px solid #4338ca;outline-offset:2px}' +
    // Lien « Écrivez-nous dans le chat » : comme les autres liens du site, en gras et en couleur, sans soulignement (Tanguy, 22/10).
    '.ps-lien{border:0;background:none;padding:0;margin:0;font:inherit;font-weight:700;color:#3730a3;text-decoration:none;cursor:pointer}' +
    '@media (max-width:600px){.ps-panneau{width:100vw;height:100vh;height:100dvh;left:0;right:0;bottom:0;border-radius:0;max-height:none}}' +
    // Peu de hauteur (clavier du téléphone ouvert, petit écran) : la conversation garde la place. En-tête et champ
    // resserrés, la mention sous le champ s'efface le temps de la saisie (07/12). Le titre garde sa taille : il ne
    // rétrécit plus d'un coup quand le clavier s'ouvre (7e passe clavier, 10/12).
    '.ps-note.ps-plein{color:var(--ps-texte);font-weight:700}.ps-panneau.ps-serre .ps-note:not(.ps-plein){display:none}.ps-panneau.ps-serre .ps-tete{padding:.15rem .5rem .15rem 1rem}' +
    // 2e passe (Tanguy, 31/12). Croix dessinée, bande « Une remarque » d'un bord à l'autre.
    '.ps-tete button,.ps-r-tete button{display:flex;align-items:center;justify-content:center;margin:0;box-shadow:none}' +
    '.ps-panneau .ps-remarque{border-radius:0;justify-content:center}' +
    // Une demande ou une remarque se remplit : elle a toute la fenêtre, un seul endroit où écrire (ps-remplit).
    '.ps-panneau.ps-remplit .ps-saisie,.ps-panneau.ps-remplit .ps-apercu,.ps-panneau.ps-remplit .ps-note,.ps-panneau.ps-remplit .ps-remarque{display:none}' +
    '@media (min-width:601px){.ps-panneau{transition:height .22s ease-out}.ps-panneau.ps-remplit{height:min(720px,calc(100vh - ' + (bas + 24) + 'px))}}' +
    // Étapes et puces : le numéro à gauche, le texte aligné.
    '.ps-l{display:flex;gap:.5rem;margin:.4rem 0 0}.ps-l>span{flex:none;min-width:1.1rem;font-weight:700;color:var(--ps-clair,var(--ps-indigo-fonce))}.ps-l>div{flex:1;min-width:0}.ps-l+.ps-p{margin-top:.6rem}.ps-p+.ps-p{margin-top:.6rem}' +
    // Envoyé : une coche verte.
    '.ps-ia.ps-fait{position:relative;padding-left:3.3rem}.ps-fait::before,.ps-fait::after{content:"";position:absolute;left:.9rem;top:.8rem;width:1.7rem;height:1.7rem;border-radius:50%;background:#15803d}' +
    '.ps-fait::after{background:#fff;-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'black\' stroke-width=\'3\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M6.5 12.5l4 4 7.5-8\'/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'black\' stroke-width=\'3\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M6.5 12.5l4 4 7.5-8\'/%3E%3C/svg%3E") center/contain no-repeat}' +
    '@keyframes ps-pose{0%{scale:.4;opacity:0}70%{scale:1.12}100%{scale:1;opacity:1}}@media (prefers-reduced-motion:no-preference){.ps-fait::before,.ps-fait::after{animation:ps-pose .35s .1s ease-out both}}' +
    '.ps-note.ps-demande{font-size:.95rem;color:var(--ps-texte)}.ps-demande .ps-ia-dit{display:none}.ps-demande .ps-neuf::before{content:none}.ps-demande .ps-neuf button{padding:.3rem .7rem}' +
    // La suite est plus bas (réponse longue, bouton sous le bord) : une flèche ronde à droite, là où les réponses ne vont pas.
    '.ps-plus{position:relative;height:0;z-index:1}.ps-panneau .ps-plus button{position:absolute;right:.7rem;bottom:.7rem;width:44px;height:44px;margin:0;padding:0;border-radius:50%;border:1px solid var(--ps-ligne);background:var(--ps-carte);color:var(--ps-clair,var(--ps-indigo));box-shadow:0 3px 12px rgba(36,33,47,.18);display:flex;align-items:center;justify-content:center;cursor:pointer;transition:opacity .2s ease-out,visibility .2s,scale .1s}' +
    '.ps-panneau .ps-plus button.ps-cache{opacity:0;visibility:hidden}@media (prefers-reduced-motion:reduce){.ps-panneau .ps-plus button{transition:none}}' +
    '.ps-panneau.ps-serre .ps-saisie{padding:.5rem}.ps-panneau.ps-serre .ps-fil{padding:.7rem 1rem}';

  // L'appli en sombre (Tanguy, 31/12) : la bulle suit, demande à l'équipe comprise (chat-declaration.js prend les mêmes
  // couleurs). « Sombre » choisi dans Réglages, ou « Automatique » sur un téléphone en sombre, comme famille.css. Le site
  // n'a pas de version sombre : il reste clair.
  // --ps-clair : le bleu des mots et des dessins posés sur un fond sombre (--ps-indigo reste le fond des boutons).
  var SOMBRE = [
    ['', '--ps-fond:#121110;--ps-carte:#1e1c1a;--ps-texte:#f5f5f4;--ps-gris:#a8a29e;--ps-ligne:#3a3633;--ps-indigo:#5b54ee;--ps-indigo-fonce:#c7d2fe;--ps-doux:#2a2850;--ps-clair:#a5b4fc;--ps-rouge:#f87171;color-scheme:dark;box-shadow:0 12px 40px rgba(0,0,0,.6)'],
    [' textarea::placeholder', 'color:var(--ps-gris);opacity:1'],
    [' button:focus-visible', 'outline-color:var(--ps-clair)'],
    [' a.ps-aller:focus-visible', 'outline-color:var(--ps-clair)'],
    [' .ps-attente span', 'background:var(--ps-clair)'],
    [' .ps-etapes li', 'color:var(--ps-gris)'],
    [' .ps-etapes li.ps-encours', 'color:var(--ps-texte)'],
    [' .ps-patience', 'color:var(--ps-gris)'],
    [' .ps-remarque svg', 'color:var(--ps-clair)'],
    [' .ps-apercu span.ps-rate b', 'color:var(--ps-rouge)'],
    [' .ps-erreur', 'color:var(--ps-rouge)'],
    [' .ps-erreur.ps-alerte', 'background:#3a1f1f'],
    [' .ps-aller:hover', 'background:#4f46e5'],
    [' .ps-aller.ps-ecrire', 'background:var(--ps-carte);color:var(--ps-indigo-fonce)'],
    [' .ps-aller.ps-ecrire:hover', 'background:var(--ps-doux)'],
    [' .ps-lien', 'color:var(--ps-indigo-fonce)'],
    [' .ps-decl .ps-d-choix button svg', 'color:var(--ps-clair)'],
    [' .ps-decl .ps-d-ajout svg', 'color:var(--ps-clair)'],
    [' .ps-decl .ps-d-prendre svg', 'color:var(--ps-clair)']
  ];
  function enSombre(racine) {
    return SOMBRE.map(function (r) { return racine + ' .ps-panneau' + r[0] + '{' + r[1] + '}'; }).join('');
  }
  if (PAGE === 'appli') {
    css += enSombre(':root[data-theme="dark"]') +
      '@media (prefers-color-scheme:dark){' + enSombre(':root:not([data-theme="light"])') + '}';
  }

  // La conversation est gardée sur l'appareil (Tanguy, 04/12 : « on reprend là où on était ») : page rechargée, autre
  // page du site, onglet ou navigateur fermé puis rouvert, appli installée relancée. Elle s'efface toute seule
  // GARDE_JOURS jours après le dernier message. Si le téléphone refuse (navigation privée), elle tient au moins le
  // temps de l'onglet (sessionStorage), sinon le temps de la page.
  var GARDE_JOURS = 7;
  var CLE_BROUILLON = 'papote-support-brouillon';
  var familleGardee = null; // appli : la famille de la conversation gardée (elle ne suit pas un autre compte)
  var gardeSure = true;     // false : rien ne s'écrit sur cet appareil, la conversation ne vit que dans la page
  function lireConversation() {
    var brut = null;
    familleGardee = null;
    try { brut = localStorage.getItem(CLE); } catch (e) { /* navigation privée */ }
    if (!brut) { try { brut = sessionStorage.getItem(CLE); } catch (e) { /* navigation privée */ } }
    try {
      var d = JSON.parse(brut);
      var liste = Array.isArray(d) ? d : null; // ancienne version : la liste seule
      if (!liste && d && Array.isArray(d.m) && Date.now() - d.le < GARDE_JOURS * 86400000) {
        liste = d.m;
        familleGardee = typeof d.f === 'string' ? d.f : null;
      }
      return (liste || []).filter(function (m) {
        return m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && (m.content || typeof m.image === 'string');
      });
    } catch (e) { return []; }
  }
  function familleOuverte() {
    try { var f = typeof window.papoteFamille === 'function' ? window.papoteFamille() : null; return f ? String(f) : null; } catch (e) { return null; }
  }
  // La conversation garde la famille où elle a commencé, même si une réponse arrive après un changement de famille.
  function autreFamille() { var f = familleOuverte(); return !!(f && familleGardee && f !== familleGardee); }
  function ecrireConversation() {
    if (!familleGardee) familleGardee = familleOuverte();
    if (!historique.length) {
      familleGardee = null;
      try { localStorage.removeItem(CLE); } catch (e) { /* rien */ }
      try { sessionStorage.removeItem(CLE); } catch (e) { /* rien */ }
      return;
    }
    var texte = JSON.stringify({ le: Date.now(), f: familleGardee, m: historique.slice(-40) }); // plus que les 24 messages envoyés au serveur
    try {
      localStorage.setItem(CLE, texte);
      gardeSure = true;
      try { sessionStorage.removeItem(CLE); } catch (e) { /* rien */ }
    } catch (e) {
      // Plus de place : la version d'avant ne doit pas être relue à la place de celle-ci.
      try { localStorage.removeItem(CLE); } catch (e3) { /* rien */ }
      try { sessionStorage.setItem(CLE, texte); gardeSure = true; } catch (e2) { gardeSure = false; }
    }
  }
  var historique = lireConversation();
  // Arrivée depuis le site par « Dans l'appli » : l'écran demandé attend la connexion
  // (un lien de connexion reçu par e-mail peut rouvrir l'appli dans un autre onglet : d'où localStorage, 30 minutes).
  var suite = PAGE === 'appli' ? lireSuite() : null;
  if (suite) {
    try {
      localStorage.setItem(CLE_SUITE, JSON.stringify({ ecran: suite.ecran, le: Date.now() }));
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
  // Gardées 7 jours comme la conversation ; celles d'avant le 31/12, sans date, comptent à partir de maintenant.
  try {
    contact = JSON.parse(localStorage.getItem(CLE_CONTACT));
    if (contact && !contact.le) { contact.le = Date.now(); localStorage.setItem(CLE_CONTACT, JSON.stringify(contact)); }
    if (contact && Date.now() - contact.le > GARDE_JOURS * 86400000) { contact = null; localStorage.removeItem(CLE_CONTACT); }
  } catch (e) { contact = null; }
  // Périmées, la conversation et la commande commencée (commande.html, 24 h) s'effacent vraiment, sur toutes les pages.
  try { if (!historique.length) localStorage.removeItem(CLE); } catch (e) { /* rien */ }
  try {
    var commencee = JSON.parse(localStorage.getItem('papote-commande') || 'null');
    if (commencee && !(Date.now() - commencee.t < 24 * 3600000)) localStorage.removeItem('papote-commande');
  } catch (e) { /* rien */ }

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

  // Croix dessinée : le signe « × » changeait de taille et de graisse selon la page.
  var CROIX = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  function el(tag, cls, texte) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (texte) n.textContent = texte;
    return n;
  }
  // Envoi raté : encadré commun du site, la première phrase en gras sur sa ligne, la suite en texte noir (Tanguy, 5/12).
  function enGras(n, texte) {
    var m = /^(.*?[.!?])\s+(\S[\s\S]*)$/.exec(texte || '');
    n.className = 'ps-erreur ps-alerte';
    n.textContent = m ? m[1] : (texte || '');
    if (m) n.appendChild(el('small', '', m[2]));
  }

  // La bulle flotte en bas à droite : quand elle se pose sur un bouton, un lien-bouton ou un champ de la page, elle
  // s'efface (classe ps-gene) jusqu'à ce que la page ait défilé au-delà. Sur la page de commande, elle est rangée
  // dans la barre « Payer » (position static) : rien à surveiller.
  function surveillerGene(bouton) {
    var SEL = 'button, a.btn, a[class*="btn"], input:not([type=hidden]), select, textarea, [role=button], summary';
    var prevu = false;
    function chevauche(a, b) { return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top; }
    function juger() {
      prevu = false;
      if (getComputedStyle(bouton).position !== 'fixed') { bouton.classList.remove('ps-gene'); return; }
      var r = bouton.getBoundingClientRect(); // l'opacité ne change pas la place : pas besoin de retirer la classe
      if (!r.width) return;
      // Un peu d'avance au-dessus et au-dessous (48 px) : la bulle a fini de s'effacer quand le bouton arrive sous
      // elle, même en défilant vite (CI du 10/12 : encore visible, en train de s'effacer, sur « Me prévenir »).
      var zone = { left: r.left - 4, right: r.right + 4, top: r.top - 48, bottom: r.bottom + 48 };
      var gene = [].some.call(document.querySelectorAll(SEL), function (x) {
        if (x === bouton || bouton.contains(x) || x.closest('.ps-panneau, .ps-bouton')) return false;
        var b = x.getBoundingClientRect();
        if (!b.width || !b.height || b.bottom < zone.top || b.top > zone.bottom) return false;
        var st = getComputedStyle(x);
        return st.visibility !== 'hidden' && Number(st.opacity) > 0.05 && chevauche(zone, b);
      });
      bouton.classList.toggle('ps-gene', gene);
    }
    function plusTard() { if (!prevu) { prevu = true; requestAnimationFrame(juger); } }
    addEventListener('scroll', plusTard, { passive: true });
    addEventListener('resize', plusTard);
    if (window.MutationObserver) new MutationObserver(function (l) { if (l.some(function (m) { return m.target !== bouton && !bouton.contains(m.target) && !(m.target.closest && m.target.closest('.ps-panneau')); })) plusTard(); }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'class', 'open'] });
    plusTard();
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
    var fermer = el('button');
    fermer.innerHTML = CROIX;
    fermer.type = 'button';
    fermer.setAttribute('aria-label', 'Fermer');
    tete.appendChild(fermer);
    var fil = el('div', 'ps-fil');
    fil.setAttribute('aria-live', 'polite');
    var saisie = el('form', 'ps-saisie');
    var zone = el('textarea');
    zone.rows = 1;
    zone.maxLength = 2000;
    zone.placeholder = 'Votre question';
    zone.setAttribute('aria-label', 'Votre question');
    var envoyer = el('button');
    envoyer.type = 'submit';
    envoyer.setAttribute('aria-label', 'Envoyer');
    envoyer.title = 'Envoyer';
    envoyer.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/></svg>';
    var joindre = el('button', 'ps-joindre');
    joindre.type = 'button';
    joindre.setAttribute('aria-label', 'Joindre une image');
    joindre.title = 'Joindre une image';
    joindre.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m20.5 16-4.5-4.5L7 19.5"/></svg>';
    // Après « Envoyer » dans la page (les essais et l'appli visent « .ps-saisie button » = Envoyer), à gauche à l'écran.
    saisie.appendChild(zone);
    saisie.appendChild(envoyer);
    saisie.appendChild(joindre);
    var apercu = el('div', 'ps-apercu');
    apercu.hidden = true;
    var NOTE = 'Réponses données par une IA';
    var note = el('div', 'ps-note');
    note.appendChild(el('span', 'ps-ia-dit', NOTE));
    var ligneRemarque = el('button', 'ps-remarque');
    ligneRemarque.type = 'button';
    ligneRemarque.hidden = true;
    ligneRemarque.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z"/></svg>';
    ligneRemarque.appendChild(el('span', '', 'Une remarque ou une idée ?'));
    panneau.appendChild(tete);
    panneau.appendChild(fil);
    var plus = el('div', 'ps-plus');
    var plusBas = plus.appendChild(el('button', 'ps-cache'));
    plusBas.type = 'button';
    plusBas.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>';
    plusBas.setAttribute('aria-label', 'Voir la suite');
    panneau.appendChild(plus);
    panneau.appendChild(ligneRemarque);
    panneau.appendChild(apercu);
    panneau.appendChild(saisie);
    panneau.appendChild(note);
    // « Nouvelle conversation » : la conversation est gardée 7 jours ; ce lien la remet à zéro. Un toucher demande
    // d'abord « Effacer cette conversation ? Oui · Non », sur place : rien ne s'efface par mégarde, aucune fenêtre.
    var neuf = el('span', 'ps-neuf');
    neuf.hidden = true;
    note.appendChild(neuf);
    function lienNote(texte, cls, faire) { var b = el('button', cls, texte); b.type = 'button'; b.onclick = faire; return b; }
    function majNeuf(demande) {
      neuf.textContent = '';
      note.classList.toggle('ps-demande', !!demande && !!historique.length);
      neuf.hidden = !historique.length;
      if (neuf.hidden) return;
      if (!demande) { neuf.appendChild(lienNote('Nouvelle conversation', '', function () { majNeuf(true); neuf.querySelector('.ps-oui').focus(); })); return; }
      neuf.appendChild(document.createTextNode('Effacer la conversation ? '));
      neuf.appendChild(lienNote('Oui', 'ps-oui', function () {
        numero++; // la réponse d'une demande encore en route ne s'affichera pas
        if (enAttente) { enAttente.attente.remove(); if (enAttente.controle) enAttente.controle.abort(); enAttente = null; }
        historique = [];
        garderImage(null);
        retirerImage();
        sauver();
        filPose = false;
        contenu();
        filPose = true;
        if (!TACTILE) zone.focus();
      }));
      neuf.appendChild(lienNote('Non', '', function () { majNeuf(false); }));
    }
    document.body.appendChild(bouton);
    document.body.appendChild(panneau);
    surveillerGene(bouton);

    var TACTILE = !!(window.matchMedia && matchMedia('(hover:none) and (pointer:coarse)').matches);
    function calme() { return !window.matchMedia || !matchMedia('(prefers-reduced-motion: no-preference)').matches; }
    // Défilement du fil. Jamais d'à-coup : il glisse (sauf quand la fenêtre vient de s'ouvrir, où il est posé d'emblée).
    var filPose = false; // true : le fil est déjà à l'écran, ce qui arrive glisse
    function allerA(haut) {
      haut = Math.max(0, Math.min(haut, fil.scrollHeight - fil.clientHeight));
      if (filPose && !calme() && fil.scrollTo) { try { fil.scrollTo({ top: haut, behavior: 'smooth' }); return; } catch (e) { /* vieux navigateur */ } }
      fil.scrollTop = haut;
    }
    function enBas() { allerA(fil.scrollHeight); }
    function carteOuverte() { return fil.querySelector('.ps-decl, .ps-rappel'); }
    function allerSur(n) { allerA(n.getBoundingClientRect().top - fil.getBoundingClientRect().top + fil.scrollTop - 10); }
    // Une réponse vient d'arriver : si elle tient à l'écran avec ce qui la suit, on va en bas ; sinon on s'arrête sur
    // sa première ligne (avant, on arrivait à la fin d'une longue réponse et il fallait remonter pour la lire, 07/12).
    function montrer(bulle) {
      var debut = bulle.getBoundingClientRect().top - fil.getBoundingClientRect().top + fil.scrollTop - 10;
      if (fil.scrollHeight - debut > fil.clientHeight) allerA(debut); else enBas();
    }

    // ecrit : le texte s'écrit mot après mot (réponse qui vient d'arriver, bonjour du début). Rend la bulle ;
    // bulle.psFin = durée de l'écriture en ms (0 sans écriture), pour faire suivre les boutons d'après.
    // Mise en forme (07/12) : **gras** en vrai gras, « - » de début de ligne en puce, titres « # » sans dièse, et
    // toute adresse (https://…, e-mail de Papote) cliquable, dans un nouvel onglet. Tout passe par textContent.
    // « Réglages », 48 h, 29,90 €, e-mail : jamais coupés en fin de ligne (31/12).
    function insecables(t) {
      return t.replace(/« /g, '«\u00a0').replace(/ ([»?!:;€])/g, '\u00a0$1').replace(/(\d) (?=(?:\d{3}|h|min|Go)(?!\w))/g, '$1\u00a0').replace(/\be-mail/g, 'e\u2011mail');
    }
    var MORCEAUX = /(\*\*[^*\n]+\*\*|https?:\/\/[^\s<>"]+|contact@mapapote\.fr)/;
    function ajouter(role, texte, cls, ecrit, vignette) {
      var bulle = el('div', 'ps-msg ' + (role === 'user' ? 'ps-moi' : 'ps-ia') + (cls ? ' ' + cls : '') + (vignette && !texte ? ' ps-seule' : ''));
      // Image jointe à la question : sa vignette en haut de la bulle (une adresse data: faite ici, jamais venue d'ailleurs).
      if (role === 'user' && typeof vignette === 'string' && vignette.indexOf('data:image/jpeg;base64,') === 0) {
        var img = el('img', 'ps-img');
        img.src = vignette;
        img.alt = 'Image envoyée';
        bulle.appendChild(img);
      }
      if (role !== 'user') texte = texte.replace(/^[ \t]*[-*•][ \t]+/gm, '• ').replace(/^[ \t]*#{1,4}[ \t]+/gm, '');
      var mots = ecrit ? texte.split(/\s+/).filter(Boolean).length : 0;
      // 45 ms par mot, 1,6 s au plus pour une longue réponse.
      var pas = mots ? Math.min(45, 1600 / mots) : 0;
      var n = 0;
      var poser = function (parent, morceau) {
        morceau = insecables(morceau);
        if (!ecrit) { parent.appendChild(document.createTextNode(morceau)); return; }
        morceau.split(/(\s+)/).forEach(function (m) {
          if (!m) return;
          if (/^\s+$/.test(m)) { parent.appendChild(document.createTextNode(m)); return; }
          var mot = el('span', 'ps-mot', m);
          mot.style.animationDelay = Math.round(30 + pas * n++) + 'ms';
          parent.appendChild(mot);
        });
      };
      var enLigne = function (parent, t) {
      (role === 'user' ? [t] : t.split(MORCEAUX)).forEach(function (morceau, i) {
        if (!morceau) return;
        if (i % 2 === 0) { poser(parent, morceau); return; }
        if (morceau.slice(0, 2) === '**') { poser(parent.appendChild(el('strong')), morceau.slice(2, -2)); return; }
        // Adresse : la ponctuation de fin de phrase n'en fait pas partie.
        var fin = morceau === EMAIL ? null : /[.,;:!?)»]+$/.exec(morceau);
        var adresse = fin ? morceau.slice(0, fin.index) : morceau;
        var a = el('a', ecrit ? 'ps-mot' : '', adresse.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''));
        a.href = morceau === EMAIL ? 'mailto:' + EMAIL : adresse;
        if (morceau !== EMAIL) { a.target = '_blank'; a.rel = 'noopener'; }
        if (ecrit) a.style.animationDelay = Math.round(30 + pas * n++) + 'ms';
        parent.appendChild(a);
        if (fin) poser(parent, fin[0]);
      });
      };
      if (role === 'user' || !/^(?:•|\d{1,2}[.)]) /m.test(texte)) enLigne(bulle, texte);
      else {
        var para = null;
        texte.split('\n').forEach(function (l) {
          var m = /^(•|\d{1,2}[.)]) +(.*)$/.exec(l);
          if (m) {
            para = null;
            var rang = bulle.appendChild(el('div', 'ps-l'));
            poser(rang.appendChild(el('span')), m[1]);
            rang.appendChild(document.createTextNode(' ')); // texte copié ou lu : « 1. Ouvrez », pas « 1.Ouvrez »
            enLigne(rang.appendChild(el('div')), m[2]);
            return;
          }
          if (!l.trim()) { para = null; return; }
          if (para) para.appendChild(document.createTextNode('\n')); else para = bulle.appendChild(el('div', 'ps-p'));
          enLigne(para, l);
        });
      }
      bulle.psFin = ecrit ? Math.round(30 + pas * n) : 0;
      fil.appendChild(bulle);
      enBas();
      return bulle;
    }

    // Repère technique d'une demande envoyée (lu par le serveur, jamais montré), et les phrases qui la confirment.
    var REPERE = /^\((?:Déclaration « .* » envoyée|Demande de rappel envoyée)\)$/;
    var FAIT = /^(?:C’est envoyé !|Merci ! Votre message est bien arrivé)/;
    var REMPLISSEZ = /^Remplissez la petite demande juste en dessous/;
    function ajouterFait(t) { return ajouter('assistant', t.replace(/^([^!]+!) /, '**$1**\n'), 'ps-fait'); }
    // Demande ou remarque envoyée : la carte s'efface en fondu, la coche verte prend sa place. dit : le mot de la
    // personne, montré avant. Fenêtre redessinée entre-temps (carte déjà retirée) : tout y est déjà.
    function confirmer(carte, merci, dit) {
      var finir = function () {
        // « Retour » touché pendant l'envoi : la carte n'est plus là, la conversation se redessine avec la coche verte
        // (sinon « Contacter l'équipe » restait, comme si rien n'était parti).
        if (!carte.parentNode) { if (panneau.classList.contains('ps-ouvert') && !carteOuverte()) contenu(true); return; }
        carte.remove();
        Array.prototype.forEach.call(fil.querySelectorAll('.ps-aller-remarque'), function (b) { b.remove(); });
        Array.prototype.forEach.call(fil.querySelectorAll('.ps-ia'), function (b) { if (REMPLISSEZ.test(b.textContent)) b.remove(); });
        if (dit) ajouter('user', dit);
        ajouterFait(merci);
      };
      if (calme() || !carte.animate) { finir(); return; }
      carte.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-out', fill: 'forwards' });
      setTimeout(finir, 160);
    }

    // La bulle grandit ligne par ligne avec le texte. Sa vraie taille est posée dès le départ (rien ne saute) : seul son
    // fond, dessiné à part, descend au rythme des mots.
    function grandir(bulle) {
      if (calme() || !bulle.psFin) return;
      var lignes = [], total = bulle.offsetHeight;
      Array.prototype.forEach.call(bulle.querySelectorAll('.ps-mot'), function (m) {
        var fond = m.offsetTop + m.offsetHeight;
        if (!lignes.length || fond > lignes[lignes.length - 1].fond + 4) lignes.push({ fond: fond, ms: parseFloat(m.style.animationDelay) || 0 });
      });
      if (lignes.length < 2) return;
      var marge = total - lignes[lignes.length - 1].fond;
      var poser = function (l) { bulle.style.setProperty('--ps-reste', Math.max(-1, total - l.fond - marge - 1) + 'px'); };
      bulle.classList.add('ps-grandit');
      poser(lignes[0]);
      lignes.slice(1).forEach(function (l) { setTimeout(function () { poser(l); }, Math.max(0, l.ms - 120)); });
      setTimeout(function () { bulle.classList.remove('ps-grandit'); bulle.style.removeProperty('--ps-reste'); }, bulle.psFin + 500);
    }

    // Bulle d'attente en étapes (Tanguy, 21/12) : « Papote réfléchit… » puis « Papote écrit… » ; « Papote vérifie la
    // tablette… » avant, seulement quand le serveur l'interroge vraiment (question sur la tablette, dans l'appli).
    // Une seule ligne, qui dit ce que Papote fait en ce moment ; les étapes finies ne restent pas (Tanguy, 21/12). Sans nouvelles du serveur (vieux navigateur, réponse
    // d'un bloc), elle reste « Papote réfléchit… » : rien n'est inventé.
    // Première question de la visite (Tanguy, 21/12) : le serveur se réveille souvent (8-10 s). Une ligne qui fait
    // patienter tant qu'il n'a pas reçu la question (« recu »), et, au bout de 4 s, une petite phrase qui dit que les
    // réponses suivantes seront plus rapides.
    var PREMIERE = PAGE === 'appli' ? 'Papote ouvre votre dossier…' : 'Papote lit votre question…';
    var PATIENCE = 'La première réponse prend quelques secondes. Les suivantes sont plus rapides.';
    var dejaRepondu = false;
    function etapesDAttente() {
      var premiere = !dejaRepondu;
      var attente = ajouter('assistant', '', 'ps-attente ps-liste');
      attente.setAttribute('role', 'status');
      var liste = el('ul', 'ps-etapes');
      var encours = el('li', 'ps-encours');
      var points = el('em');
      for (var i = 0; i < 3; i++) points.appendChild(el('span'));
      var texte = el('strong');
      encours.appendChild(points);
      encours.appendChild(texte);
      liste.appendChild(encours);
      attente.appendChild(liste);
      var vues = {};
      var changer = function (t) {
        texte.textContent = t;
        attente.setAttribute('aria-label', t.replace(/…$/, ''));
      };
      changer(premiere ? PREMIERE : 'Papote réfléchit…');
      enBas();
      // Quelqu'un est peut-être en danger : sur un réseau qui ne répond plus, la réponse peut mettre une minute. Le 15 est
      // dit tout de suite, et rien n'invite à attendre.
      var urgence = parleDeDanger().trim();
      if (urgence) {
        setTimeout(function () {
          if (!attente.isConnected) return;
          attente.appendChild(el('small', 'ps-patience', urgence)).style.cssText = 'color:var(--ps-texte);font-size:1rem';
          if (!carteOuverte()) enBas();
        }, 1200);
      } else if (premiere) {
        setTimeout(function () {
          if (!attente.isConnected || vues.ecrit) return;
          attente.appendChild(el('small', 'ps-patience', PATIENCE));
          if (!carteOuverte()) enBas();
        }, 4000);
      }
      // Réponse vraiment longue (réseau faible, beaucoup de monde) : une phrase, au lieu de points qui tournent sans fin.
      setTimeout(function () {
        if (!attente.isConnected || vues.ecrit || urgence) return;
        var mot = attente.querySelector('.ps-patience') || attente.appendChild(el('small', 'ps-patience'));
        mot.textContent = 'C’est un peu plus long que d’habitude. La réponse arrive.';
        if (!carteOuverte()) enBas();
      }, 15000);
      // Nouvel essai après une coupure : la ligne repart, sans rester sur « Papote écrit… ».
      attente.reprendre = function () { vues = {}; changer('Papote réfléchit…'); };
      attente.etape = function (e) {
        if (!e || typeof e.etape !== 'string' || vues[e.etape]) return;
        vues[e.etape] = true;
        // « recu » ne change la ligne qu'à la première question (le serveur est réveillé) ; sinon, d'habitude, seulement
        // « réfléchit » puis « écrit » (Tanguy, 21/12).
        if (e.etape === 'recu' && premiere) changer('Papote réfléchit…');
        else if (e.etape === 'tablette') changer('Papote vérifie la tablette…');
        else if (e.etape === 'tablette-ok') changer('Papote réfléchit…');
        else if (e.etape === 'ecrit') changer('Papote écrit…'); // même ligne : « réfléchit » devient « écrit »
      };
      return attente;
    }

    // Lit la réponse du serveur : des lignes d'étapes ({ etape }) puis la réponse elle-même (dernière ligne). Un
    // serveur qui répond d'un bloc (une seule ligne JSON) est lu de la même façon.
    function lireReponse(r, attente) {
      var reste = '';
      var derniere = null;
      var ligne = function (l) {
        if (!l.trim()) return;
        var d;
        try { d = JSON.parse(l); } catch (e) { return; }
        if (d && typeof d.etape === 'string' && Object.keys(d).length <= 2) { etapes = true; attente.etape(d); }
        else derniere = d;
      };
      // Des étapes, puis plus rien : la connexion s'est coupée en route, le chat n'est pas en panne (31/12).
      var etapes = false;
      var fin = function () {
        ligne(reste);
        if (!derniere && etapes) throw new Error('coupée');
        return derniere || {};
      };
      if (!r.body || typeof r.body.getReader !== 'function' || typeof TextDecoder === 'undefined') {
        return r.text().then(function (t) { t.split('\n').forEach(ligne); return fin(); });
      }
      var lecteur = r.body.getReader();
      var decodeur = new TextDecoder();
      var lire = function () {
        return lecteur.read().then(function (morceau) {
          if (morceau.done) { reste += decodeur.decode(); return fin(); }
          var lignes = (reste + decodeur.decode(morceau.value, { stream: true })).split('\n');
          reste = lignes.pop();
          lignes.forEach(ligne);
          return lire();
        });
      };
      return lire();
    }

    function champ(texte, type, auto, max, valeur) {
      var l = el('label', '', texte);
      var i = el('input');
      i.type = type;
      i.autocomplete = auto;
      i.maxLength = max;
      // Prénom et nom : majuscule à chaque mot, sans correcteur (un nom rare n'est pas changé), comme dans l'appli
      // (6e et 7e passes clavier, 10/12).
      if (/-name$/.test(auto)) { i.setAttribute('autocapitalize', 'words'); i.setAttribute('autocorrect', 'off'); i.spellcheck = false; }
      if (valeur) i.value = valeur;
      l.appendChild(i);
      return { label: l, input: i };
    }

    // « Être rappelé par Tanguy » : prénom, nom, téléphone, e-mail et l'accord (case jamais pré-cochée)
    // pour recevoir les nouvelles de Papote. La fiche rejoint les contacts, puis la demande part avec la conversation.
    // voulu : la personne vient de toucher « Être rappelé » (le clavier peut s'ouvrir, même sur téléphone).
    // Le même formulaire revient tant qu'il n'est pas parti : fenêtre fermée puis rouverte, rien n'est à retaper, et un
    // envoi en route ne se refait pas.
    var rappel = null;
    function proposerRappel(voulu) {
      if (rappel) { fil.appendChild(rappel); enBas(); return; }
      var ancien = fil.querySelector('.ps-rappel');
      if (ancien) ancien.remove();
      var form = rappel = el('form', 'ps-rappel');
      form.noValidate = true;
      // Tirée une fois par formulaire : « Réessayer » après une réponse perdue ne crée pas une 2e demande.
      var cle = '', parti = '';
      var tirer = function () { try { cle = Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(12)), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); } catch (e) { /* vieux navigateur : sans clé */ } };
      tirer();
      var c = contact || {};
      var prenom = champ('Prénom', 'text', 'given-name', 60, c.prenom);
      var nom = champ('Nom', 'text', 'family-name', 60, c.nom);
      var tel = champ('Téléphone', 'tel', 'tel', 30, c.telephone);
      var mel = champ('E-mail', 'email', 'email', 120, c.email);
      var lCase = el('label', 'ps-case');
      var accord = el('input');
      accord.type = 'checkbox';
      lCase.appendChild(accord);
      var texteCase = el('span');
      texteCase.appendChild(el('b', '', 'Oui, je veux les bons plans Papote'));
      texteCase.appendChild(document.createTextNode(' : offres, nouveautés et idées pour garder le lien avec vos proches, par e\u2011mail.'));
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
      var go = el('button', '', 'Envoyer');
      go.type = 'submit';
      // Croix ou Retour partout (Tanguy) : le formulaire se replie en un bouton « Contacter l'équipe », sous la réponse qui
      // le proposait ; un toucher le rouvre. Prénom et nom côte à côte : le formulaire tient sur un écran (07/12).
      var teteR = el('div', 'ps-r-tete');
      teteR.appendChild(el('strong', '', 'Contacter l’équipe'));
      var croix = el('button');
      croix.innerHTML = CROIX;
      croix.type = 'button';
      croix.setAttribute('aria-label', 'Fermer le formulaire');
      croix.onclick = function () {
        form.remove();
        var b = el('button', 'ps-aller ps-rouvrir', 'Contacter l’équipe');
        b.type = 'button';
        b.onclick = function () { b.remove(); proposerRappel(true); };
        fil.appendChild(b);
        enBas();
      };
      teteR.appendChild(croix);
      var duo = el('div', 'ps-r-duo');
      duo.appendChild(prenom.label);
      duo.appendChild(nom.label);
      [teteR, duo, tel.label, mel.label, lCase, mention, erreur, go].forEach(function (n) { form.appendChild(n); });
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
          erreur.className = 'ps-erreur';
          erreur.textContent = manque[1];
          (manque[0] === prenom || manque[0] === nom ? duo : manque[0].label).insertAdjacentElement('afterend', erreur);
          // Téléphone : on montre le champ à remplir, sans ouvrir le clavier (Tanguy, 07/12 : on n'ouvre rien tout seul).
          if (TACTILE) manque[0].input.scrollIntoView({ block: 'center', behavior: 'smooth' }); else manque[0].input.focus();
          return;
        }
        erreur.textContent = '';
        // Corrigée depuis un envoi sans réponse : le serveur l'a peut-être déjà, il prendrait celle-ci pour la même.
        var contenuEnvoye = JSON.stringify([v.prenom, v.nom, v.telephone, v.email]);
        if (parti && parti !== contenuEnvoye) tirer();
        parti = contenuEnvoye;
        // Téléphone : la demande part, le clavier se range tout seul (Tanguy, 07/12).
        if (TACTILE && form.contains(document.activeElement) && document.activeElement.blur) document.activeElement.blur();
        // Le bouton dit ce qu'il fait pendant l'envoi (Tanguy, 2/11 : un signe à chaque attente de plus de 0,25 s).
        go.disabled = true;
        go.classList.add('ps-envoi');
        go.textContent = 'Envoi…';
        // Comme pour l'assistant : une photo envoyée sans un mot porte « (image jointe) » ; vide, la demande était refusée (31/12).
        var conversation = pourServeur();
        while (conversation.length && conversation[conversation.length - 1].role !== 'user') conversation.pop();
        poster({ inscription: { prenom: v.prenom, nom: v.nom, telephone: v.telephone, email: v.email, marketing: accord.checked } })
          .then(function () {
            if (rappel === form) { // sinon : déconnexion entre-temps (oublier), rien ne reste sur ce téléphone
              contact = v;
              v.le = Date.now();
              try { localStorage.setItem(CLE_CONTACT, JSON.stringify(v)); } catch (e) { /* navigation privée */ }
            }
            return poster({ messages: conversation, contact: { nom: v.prenom + ' ' + v.nom, telephone: v.telephone, email: v.email, cle: cle } });
          })
          .then(function () {
            if (rappel !== form) return;
            rappel = null;
            var merci = 'C’est envoyé ! Nous vous répondons sous 48 h, par téléphone ou par e-mail.';
            noter('(Demande de rappel envoyée)', merci);
            confirmer(form, merci);
          })
          .catch(function (d) {
            go.disabled = false;
            go.classList.remove('ps-envoi');
            go.textContent = 'Réessayer';
            form.insertBefore(erreur, go);
            // Une ligne en gras, puis le texte en noir (5/12).
            enGras(erreur, (d && d.erreur) || ('Envoi impossible. Écrivez-nous à ' + EMAIL + '.'));
          });
      };
      fil.appendChild(form);
      enBas();
      // Téléphone : le clavier ne s'ouvre jamais tout seul, même quand la personne a demandé à être rappelée (Tanguy,
      // 07/12 : « Rappel ouvre direct le clavier, ça fait agressif ») ; elle touche le champ qu'elle veut remplir.
      if (!TACTILE) prenom.input.focus({ preventScroll: !voulu });
    }

    // « Être rappelé » n'est plus proposé sous chaque réponse (Tanguy, 04/12) : le formulaire ne vient que lorsque
    // l'assistant passe la main, c'est-à-dire quand la personne le demande ou qu'il ne peut vraiment pas répondre
    // sans l'équipe (le serveur renvoie alors contact: true).

    function sauver() { ecrireConversation(); majNeuf(false); }
    // Demande ou remarque envoyée, notée dans la conversation. Une question attend encore sa réponse : elle reste la
    // dernière, sinon ni « Réessayer » ni la page rechargée ne la retrouvent.
    function noter(dit, merci) {
      var i = historique.length;
      if (enAttente) while (i && historique[i - 1].role === 'user') i--;
      historique.splice(i, 0, { role: 'user', content: dit }, { role: 'assistant', content: merci });
      sauver();
    }
    function jourDe(t) { var d = new Date(t); return d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate(); }
    function nomJour(t) {
      var hier = new Date(); hier.setDate(hier.getDate() - 1);
      if (jourDe(t) === jourDe(Date.now())) return 'Aujourd’hui';
      if (jourDe(t) === jourDe(hier.getTime())) return 'Hier';
      try { var n = new Date(t).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); return n.charAt(0).toUpperCase() + n.slice(1); }
      catch (e) { return ''; }
    }

    // Bonjour et questions proposées : là dès l'ouverture, sans fausse attente (Tanguy, 31/12).
    // sansRelance : la conversation vient d'être relue parce qu'un autre onglet l'a changée ; c'est lui qui attend
    // la réponse, on ne redemande rien ici.
    function contenu(sansRelance) {
      majSaisie();
      fil.textContent = '';
      ajouter('assistant', 'Bonjour ! Je vous écoute.');
      if (!historique.length) {
        var idees = el('div', 'ps-idees ps-suite');
        SUGGESTIONS.forEach(function (q) {
          var b = el('button', '', q);
          b.type = 'button';
          b.onclick = function () { poser(q); };
          idees.appendChild(b);
        });
        fil.appendChild(idees);
      }
      // Conversation d'un autre jour : une petite ligne dit de quand datent les messages (« Hier », « lundi 30
      // novembre »…), puis « Aujourd'hui » si elle continue. Une conversation du jour n'a aucune ligne.
      var jourVu = null;
      var autreJour = historique.some(function (m) { return m.t && jourDe(m.t) !== jourDe(Date.now()); });
      historique.forEach(function (m, i) {
        if (autreJour && m.t && jourDe(m.t) !== jourVu) { jourVu = jourDe(m.t); fil.appendChild(el('div', 'ps-jour', nomJour(m.t))); }
        if (m.role === 'user' && REPERE.test(m.content)) return; // repère pour l'assistant, pas pour la personne
        var suivant = historique[i + 1];
        var partie = !!(suivant && REPERE.test(suivant.content));
        if (partie && REMPLISSEZ.test(m.content)) return;
        if (m.role === 'assistant' && FAIT.test(m.content)) { ajouterFait(m.content); return; }
        ajouter(m.role, m.contact ? sansRenvoi(m.content) : m.content, '', false, m.image);
      });
      majNeuf(false);
      var dernier = historique[historique.length - 1];
      if (enAttente) {
        // Fenêtre refermée puis rouverte pendant l'attente : les trois points sont toujours là.
        fil.appendChild(enAttente.attente);
        enBas();
      } else if (dernier && dernier.role === 'user') {
        // Question restée sans réponse (page rechargée, fermée ou quittée pendant l'attente) : elle est reposée toute
        // seule, la personne n'a rien à retaper.
        if (!sansRelance) demander();
      } else if (dernier) suites(dernier);
      // Carte « Votre remarque ou idée » ouverte (ou texte en cours gardé) : elle revient sous la conversation.
      if (remarquePossible()) window.PapoteDeclaration.remarque(outilsRemarque(), { reprise: true });
      if (!filPose) fil.scrollTop = fil.scrollHeight;
    }

    // Ce qui suit la dernière réponse : boutons proposés, formulaire quand l'assistant passe la main,
    // ou « Réessayer » si la réponse n'est pas arrivée. Pareil à l'arrivée de la réponse et quand on retrouve la
    // conversation plus tard : rien de ce qui était proposé ne manque au retour.
    function suites(m) {
      // L'assistant est en panne (m.contact) : « Réessayer », puis « Contacter l'équipe » comme d'habitude.
      if (m.erreur) { boutonReessayer(); if (m.indispo) boutonEcrire(); if (!m.contact) return; }
      if (Array.isArray(m.choix)) {
        if (boutonsChoix(m)) return;
      } else boutonsAller(m.actions, m.remarque);
      if (m.contact) {
        // Tanguy, 17/12 : c'est à la personne de choisir de nous contacter. Un bouton, et la demande (ou « Être
        // rappelé » sur le site) seulement si elle le touche ; touché une fois, elle revient ouverte au retour.
        if (m.contactOuvert) { ouvrirContact(m); return; }
        var b = el('button', 'ps-aller ps-contacter' + (m.erreur ? ' ps-ecrire' : ''), 'Contacter l’équipe');
        b.type = 'button';
        b.onclick = function () { b.remove(); m.contactOuvert = true; sauver(); ouvrirContact(m); };
        fil.appendChild(b);
        enBas();
      }
    }
    // Demande à l'équipe affichée : on la referme, le bouton « Contacter l'équipe » revient. false si rien d'ouvert.
    function fermerContact() {
      var dernier = historique[historique.length - 1];
      if (!dernier || !dernier.contactOuvert || !fil.querySelector('.ps-decl, .ps-rappel')) return false;
      dernier.contactOuvert = false;
      sauver();
      contenu(true);
      return true;
    }
    // « Touchez « Contacter l'équipe » juste en dessous » : le bouton le dit déjà. La phrase ne se montre pas, seul le
    // délai reste (l'historique la garde entière, le serveur la lit).
    function sansRenvoi(t) {
      var delai = false;
      var c = String(t).replace(/\s*[^.!?\n]*« ?Contacter l.équipe ?» juste en dessous([^.!?\n]*)[.!?]/, function (tout, suite) { delai = /sous 48/.test(suite); return ''; }).trim();
      if (!c) return t;
      return delai && !/48/.test(c) ? c + ' L’équipe vous répond sous 48 h.' : c;
    }
    function ouvrirContact(m) {
      // motifForce (sujet choisi tout droit dans l'appli) ne joue qu'une fois : ensuite, la demande en cours, même
      // passée à un autre sujet par « Changer », est retrouvée telle quelle.
      var force = !!m.motifForce;
      if (force) { delete m.motifForce; sauver(); }
      if (declarationPossible()) proposerDeclaration(m.motif, force); else proposerRappel(true);
      var c = fil.querySelector('.ps-decl,.ps-rappel');
      majLigneRemarque();
      if (c) { c.classList.add('ps-suite'); c.style.animationDelay = '0ms'; allerSur(c); }
    }

    // Même règle que functions/etat-frais.js (danger) : la question, tout ce qui est resté sans réponse, parle peut-être
    // d'une personne en danger ; la phrase à ajouter, ou ''. Lu ici, sur l'appareil : il n'y a pas de connexion.
    function parleDeDanger() {
      var q = '';
      for (var i = historique.length - 1; i >= 0; i--) {
        if (historique[i].role === 'user') q = String(historique[i].content || '') + '\n' + q;
        else if (!historique[i].erreur) break;
      }
      var noires = /suicid|(?:veu[xt]|voudrais?t?|aimerais?t?|envie d[e’']|pr[ée]f[èe]re) ?(?:mourir(?! de rire)|en finir(?! avec (?!la vie))|ne plus vivre|plus vivre)|(?:me|se) tuer|mettre fin [àa] (?:mes|ses) jours/i.test(q);
      var oui = noires || /^(?![\s\S]*(?:tablette|[ée]cran) (?:de|[àa]|chez) [^.,;]{0,25}(?:tomb|bouge|se r[ée]veille))[\s\S]*\b(?:maman|mamie|mamy|papa|papi|papy|m[èe]re|p[èe]re|grand-m[èe]re|grand-p[èe]re|tante|oncle|mari|femme|voisine?|je)\s+(?:est|suis|a fait|a eu|fait|s[’']est|me suis|ne|n[’']a|a)\s(?:(?!tablette|[ée]cran)[^.,;!?\n]){0,20}(?:tomb[ée]e?(?![a-zà-ÿ])|\bchute|malaise|bless[ée]|respire|(?:perdu|perd) connaissance|[ée]vanoui|\bAVC\b|(?:crise|arr[êe]t) cardiaque|bouge (?:plus|pas)|se r[ée]veille (?:plus|pas))/i.test(q)
        || (/\btomb[ée]e?s?(?![a-zà-ÿ])|\bchute\b|malaise|inconscient|(?:perdu|sans|perd) connaissance|respire|\bsang\b|saigne|\bAVC\b|infarctus|(?:crise|arr[êe]t) cardiaque|h[ée]morragie|[ée]touff|convuls|[ée]vanoui|bless[ée]|paralys|poitrine|bouche (?:tordue|de travers)|mal [àa] parler|aval[ée].{0,25}(?:m[ée]dicament|comprim|cachet|produit)|incendie|\bau feu\b|\ble feu\b|me frappe|agress(?:[ée]|er|ion)|cambriol|urgence|au secours/i.test(q) && !/tablette|écran|ecran|batterie|charg|wi-?fi/i.test(q));
      if (!oui) return '';
      return '\n\nSi quelqu\u2019un est en danger, appelez le 15 ou le 112 tout de suite.' + (noires ? ' Le 3114 est là aussi pour en parler, jour et nuit, gratuitement.' : '');
    }

    // Réponse pas arrivée (connexion coupée, panne) : un bouton repose la question, sans rien retaper.
    function boutonReessayer() {
      var b = el('button', 'ps-aller ps-reessayer', 'Réessayer');
      b.type = 'button';
      b.onclick = function () {
        if (enAttente) return;
        // Une demande ou une remarque a pu partir depuis la panne : la question d'avant redevient la dernière.
        var fin = historique.length;
        while (fin && !historique[fin - 1].erreur) fin--;
        var debut = fin;
        while (debut && (historique[debut - 1].erreur || historique[debut - 1].role === 'user')) debut--;
        var sansReponse = historique.splice(debut, fin - debut).filter(function (m) { return !m.erreur; });
        historique = historique.concat(sansReponse);
        sauver();
        contenu();
      };
      fil.appendChild(b);
      enBas();
    }

    // Chat en panne (23/12) : « Nous écrire » ouvre un e-mail à l'équipe avec la dernière question déjà écrite, dans
    // la messagerie du téléphone (le chat ne se ferme pas). Seul cas où le chat renvoie vers l'e-mail (règle du 19/11).
    function boutonEcrire() {
      var question = '';
      for (var i = historique.length - 1; i >= 0; i--) { if (historique[i].role === 'user') { question = String(historique[i].content || ''); break; } }
      var a = el('a', 'ps-aller ps-ecrire', 'Nous écrire');
      a.href = 'mailto:' + EMAIL + '?subject=' + encodeURIComponent('Question sur Papote')
        + (question ? '&body=' + encodeURIComponent(question.replace(/^\(image jointe\)\s*/, '').slice(0, 1500)) : '');
      a.target = '_blank';
      a.rel = 'noopener';
      fil.appendChild(a);
      enBas();
    }

    // « Envoyer » : effacé pendant l'attente tant que rien n'est écrit, présent dès que la personne écrit.
    function majSaisie() {
      var ecrit = !!zone.value.trim() || !!(imageJointe && imageJointe.data);
      saisie.classList.toggle('ps-attend', !!enAttente);
      saisie.classList.toggle('ps-ecrit', ecrit);
      envoyer.disabled = !!enAttente && !ecrit;
    }

    // Appli à jour (jeton exposé) et chat-declaration.js chargé : demande guidée ; sinon l'ancien « Être rappelé ».
    function declarationPossible() { return PAGE === 'appli' && window.PapoteDeclaration && window.papoteJeton; }
    function proposerDeclaration(motif, force) {
      window.PapoteDeclaration.proposer({
        fil: fil, ajouter: ajouter, noter: noter, sauver: sauver, fermer: fermerContact, confirmer: confirmer,
        historique: function () { return historique; },
      }, motif, force);
    }

    // « Votre remarque ou idée » (chat-declaration.js) : appli à jour et connectée seulement.
    function remarquePossible() { return !!(declarationPossible() && window.PapoteDeclaration.remarque); }
    function outilsRemarque() {
      return { fil: fil, ajouter: ajouter, confirmer: confirmer, noter: noter, sauver: sauver, historique: function () { return historique; } };
    }
    function ouvrirRemarque(texte, origine) {
      if (!remarquePossible()) return false;
      var ok = window.PapoteDeclaration.remarque(outilsRemarque(), { texte: texte || '', origine: origine || 'chat' });
      majLigneRemarque(); // la fenêtre prend sa taille avant qu'on amène la carte en haut
      var carte = fil.querySelector('.ps-decl');
      if (carte) allerSur(carte);
      return ok;
    }
    ligneRemarque.onclick = function () { ouvrirRemarque('', 'chat'); };
    // Tanguy, 17/12 : la ligne « Une remarque ou une idée ? » s'efface pendant qu'une demande à l'équipe (ou une
    // remarque) se remplit dans le fil ; elle revient quand la carte s'en va (envoyée, Retour, nouvelle conversation).
    function majLigneRemarque() {
      var carte = fil.querySelector('.ps-decl, .ps-rappel');
      // Tanguy, 23/12 : avec le bouton « Envoyer ma remarque à l'équipe » sous la dernière réponse, la ligne ferait
      // doublon ; elle revient au message suivant (les boutons de la réponse précédente sont alors retirés).
      var cacher = !remarquePossible() || !!carte || !!fil.querySelector('.ps-aller-remarque');
      var remplissait = panneau.classList.contains('ps-remplit');
      panneau.classList.toggle('ps-remplit', !!carte);
      // Ordinateur : la fenêtre reprend sa taille en 0,22 s ; la fin de la conversation reste visible.
      if (remplissait && !carte) setTimeout(enBas, 240);
      var boutonRemarque = fil.querySelector('.ps-aller-remarque');
      if (boutonRemarque) boutonRemarque.style.display = carte ? 'none' : '';
      if (ligneRemarque.hidden !== cacher) ligneRemarque.hidden = cacher;
    }
    // Flèche « Voir la suite » : là tant qu'il reste plus d'une ligne sous le bord, jamais sur un formulaire.
    function majPlus() {
      var reste = fil.scrollHeight - fil.clientHeight - fil.scrollTop;
      plusBas.classList.toggle('ps-cache', reste < 40 || panneau.classList.contains('ps-remplit'));
    }
    var plusPrevu = 0; // un glissement en cours ne fait pas clignoter la flèche : elle attend qu'il s'arrête
    function voirPlus() { clearTimeout(plusPrevu); if (!plusBas.classList.contains('ps-cache')) majPlus(); plusPrevu = setTimeout(majPlus, 250); }
    fil.addEventListener('scroll', voirPlus, { passive: true });
    addEventListener('resize', voirPlus);
    // Un écran de plus à chaque toucher, une ligne en commun : on lit la suite sans rien sauter.
    plusBas.onclick = function () { allerA(fil.scrollTop + fil.clientHeight - 40); };
    if (window.MutationObserver) new MutationObserver(function () { majLigneRemarque(); voirPlus(); }).observe(fil, { childList: true });

    // Appeler le proche : la tuile de l'accueil de l'appli, avec ses propres précautions (déjà en appel, numéro à donner) ;
    // tablette sans numéro (offre sur la box) : l'appel vidéo. null : aucune des deux n'est utilisable.
    function tuileAppeler() {
      var t = document.getElementById('tile-phone');
      if (t && !t.hidden && !t.classList.contains('tile-off')) return t;
      t = document.getElementById('tile-call');
      return t && !t.hidden && !t.classList.contains('tile-off') ? t : null;
    }
    // Demande qui peut vouloir dire deux choses (Tanguy, 30/12) : deux boutons, les mots viennent du serveur.
    // Rend false si la demande à l'équipe, déjà ouverte, doit se réafficher.
    function boutonsChoix(m) {
      if (m.contactOuvert) return false;
      m.choix.slice(0, 2).forEach(function (c) {
        if (!c || typeof c.texte !== 'string') return;
        if (c.action === 'appeler' && PAGE === 'appli' && !tuileAppeler()) return;
        var b;
        if (c.action === 'appeler' && PAGE !== 'appli') {
          b = el('a', 'ps-aller', c.texte + ', dans l’appli');
          b.href = LIENS.appli[1]; b.target = '_blank'; b.rel = 'noopener';
        } else {
          b = el('button', 'ps-aller' + (c.action === 'equipe' ? ' ps-contacter' : ''), c.texte);
          b.type = 'button';
          b.onclick = function () {
            if (b.disabled) return; // double clic : un seul geste
            if (c.action === 'equipe') {
              Array.prototype.forEach.call(fil.querySelectorAll('.ps-aller'), function (n) { n.remove(); });
              m.contactOuvert = true; sauver(); ouvrirContact(m);
              return;
            }
            b.disabled = true;
            setTimeout(function () { b.disabled = false; }, 1500);
            if (c.action === 'appeler') {
              var t = tuileAppeler();
              if (!t) { b.remove(); return; }
              ouvrir(false);
              setTimeout(function () { t.click(); }, 300); // la fenêtre est partie : la suite s'ouvre au-dessus de l'accueil
              return;
            }
            var fait = false;
            try { fait = typeof window.papoteAller === 'function' && (window.papoteAller(c.action) === true || (!!REPLI[c.action] && window.papoteAller(REPLI[c.action]) === true)); } catch (e) { fait = false; }
            if (fait) ouvrir(false); else b.remove();
          };
        }
        fil.appendChild(b);
      });
      enBas();
      return true;
    }

    // Un bouton par action proposée, sous la dernière réponse seulement.
    function boutonsAller(actions, remarque) {
      (Array.isArray(actions) ? actions : []).slice(0, 2).forEach(function (nom) {
        var b;
        if (nom === 'remarque') {
          // Idée ou frustration écrite dans le chat (Tanguy, 16/12) : la carte s'ouvre avec le message tout prêt écrit
          // par l'assistant d'après ce que la personne a dit (Tanguy, 23/12), sinon avec ses propres mots.
          if (!remarquePossible()) return;
          b = el('button', 'ps-aller ps-aller-remarque', 'Envoyer ma remarque à l’équipe');
          b.type = 'button';
          b.onclick = function () {
            var dite = typeof remarque === 'string' ? remarque : '';
            if (!dite) for (var i = historique.length - 1; i >= 0; i--) if (historique[i].role === 'user') { dite = historique[i].content; break; }
            ouvrirRemarque(dite, 'assistant');
          };
          fil.appendChild(b);
          return;
        }
        if (PAGE === 'appli') {
          if (!Object.prototype.hasOwnProperty.call(ECRANS, nom) || typeof window.papoteAller !== 'function') return;
          b = el('button', 'ps-aller', ECRANS[nom]);
          b.type = 'button';
          b.onclick = function () {
            if (b.disabled) return; // double clic : un seul appel
            b.disabled = true;
            var fait = false;
            try { fait = window.papoteAller(nom) === true; } catch (e) { fait = false; }
            if (!fait && REPLI[nom]) { try { fait = window.papoteAller(REPLI[nom]) === true; } catch (e) { fait = false; } }
            // L'écran est ouvert derrière : on replie la bulle pour le montrer. Sinon le bouton disparaît.
            if (fait) ouvrir(false); else b.remove();
          };
        } else if (Object.prototype.hasOwnProperty.call(LIENS, nom)) {
          b = el('a', 'ps-aller', LIENS[nom][0]);
          b.href = LIENS[nom][1];
        } else if (Object.prototype.hasOwnProperty.call(ECRANS, nom)) {
          // Écran de l'appli proposé depuis le site : l'appli s'ouvre au bon endroit.
          b = el('a', 'ps-aller', 'Dans l’appli : ' + ECRANS[nom].replace(/^(Ouvrir|Voir) /, ''));
          b.href = lienAppli(nom);
        } else return;
        // Lien proposé en pleine conversation : nouvel onglet, la bulle et la page restent où elles en sont
        // (Tanguy, 05/12 : « déjà en train de faire un truc »).
        b.target = '_blank';
        b.rel = 'noopener';
        fil.appendChild(b);
      });
      enBas();
    }

    // Une autre famille est ouverte dans l'appli : la conversation d'avant s'efface, réponse en route comprise.
    function repartirSiAutreFamille() {
      if (PAGE !== 'appli' || !autreFamille()) return false;
      numero++;
      if (enAttente) { enAttente.attente.remove(); if (enAttente.controle) enAttente.controle.abort(); enAttente = null; }
      historique = [];
      garderImage(null);
      sauver();
      return true;
    }

    var depart = null; // animation de la fenêtre qui se referme, s'il y en a une en cours
    // Téléphone (fenêtre en plein écran) : la page derrière ne défile plus sous le doigt, et la fenêtre suit la
    // hauteur vraiment visible : clavier ouvert, l'en-tête (et sa croix) et le champ restent à l'écran, y compris
    // sur iPhone où le clavier passe par-dessus la page sans la raccourcir (07/12).
    var vue = window.visualViewport || null;
    var avantFige = null;
    var hautVu = 0; // dernière hauteur visible connue, fenêtre ouverte
    function figer(oui) {
      var h = document.documentElement;
      if (oui && avantFige === null && matchMedia('(max-width:600px)').matches) { avantFige = h.style.overflow; h.style.overflow = 'hidden'; }
      else if (!oui && avantFige !== null) { h.style.overflow = avantFige; avantFige = null; }
    }
    function ajuster() {
      var ouvert = panneau.classList.contains('ps-ouvert');
      var plein = ouvert && matchMedia('(max-width:600px)').matches;
      var haut = vue ? vue.height : window.innerHeight;
      // Resserré : très peu de hauteur, ou clavier du téléphone ouvert (un champ de la fenêtre a la main).
      var saisit = TACTILE && panneau.contains(document.activeElement) && /^(TEXTAREA|INPUT)$/.test(document.activeElement.tagName);
      panneau.classList.toggle('ps-serre', ouvert && (haut < 430 || (saisit && haut < 580)));
      // Le clavier vient de s'ouvrir (la hauteur visible a nettement baissé, un champ de la fenêtre a la main) : la
      // conversation redescend tout en bas, le dernier message reste juste au-dessus du champ (Tanguy, 09/12 :
      // « quand j'ouvre le clavier ça descend pas le chat », la fin de la conversation restait derrière le clavier).
      var baisse = ouvert && saisit && hautVu && haut < hautVu - 80;
      hautVu = ouvert ? haut : 0;
      if (baisse) setTimeout(function () { fil.scrollTop = fil.scrollHeight; }, 0);
      // Un long message en cours : la fenêtre vient de changer de taille (clavier ouvert ou refermé par « Retour »),
      // le texte se remet à la ligne autrement ; on reste là où l'on écrit, pas au milieu du message (Tanguy, 09/12).
      if (ouvert) setTimeout(finZone, 0);
      if (plein && vue) {
        panneau.style.height = Math.round(vue.height) + 'px';
        panneau.style.top = Math.round(vue.offsetTop) + 'px';
        panneau.style.bottom = 'auto';
      } else { panneau.style.height = panneau.style.top = panneau.style.bottom = ''; }
    }
    if (vue) { vue.addEventListener('resize', ajuster); vue.addEventListener('scroll', ajuster); }
    window.addEventListener('resize', ajuster);
    // Clavier ouvert, on touche « Envoyer » : le bouton prend la main et la fenêtre se desserrait SOUS le doigt, le bouton
    // montait de 49 px et l'appui tombait à côté, rien ne partait (31/12). La fenêtre attend donc la fin de l'appui.
    panneau.addEventListener('focusin', function (e) { if (/^(TEXTAREA|INPUT)$/.test(e.target.tagName)) ajuster(); else setTimeout(ajuster, 0); });
    panneau.addEventListener('focusout', function () { setTimeout(ajuster, 0); });
    // Retour du téléphone (07/12) : fenêtre en plein écran, « Retour » la referme au lieu de quitter la page.
    // Site : la fenêtre pose sa propre marche dans l'historique à l'ouverture, et la reprend si on ferme par la croix.
    // Appli : c'est elle qui tient son historique ; elle demande papoteChat.estOuvert() puis papoteChat.fermer().
    function marche() { try { return !!(history.state && history.state.psChat); } catch (e) { return false; } }
    window.addEventListener('popstate', function () {
      if (PAGE !== 'site' || !panneau.classList.contains('ps-ouvert') || marche()) return;
      // Formulaire « Être rappelé » ouvert : Retour le referme, la fenêtre du chat reste (sa marche est reposée).
      if (fermerContact()) { try { history.pushState({ psChat: true }, ''); } catch (e) { /* la croix suffit */ } return; }
      ouvrir(false, true);
    });
    // parRetour : fermée par le Retour du téléphone, la marche est déjà reprise.
    function ouvrir(oui, parRetour) {
      var etait = panneau.classList.contains('ps-ouvert');
      if (PAGE === 'site') {
        try {
          if (oui && !etait && !marche() && matchMedia('(max-width:600px)').matches) history.pushState({ psChat: true }, '');
          else if (!oui && etait && !parRetour && marche()) history.back();
        } catch (e) { /* historique indisponible : la croix suffit */ }
      }
      if (depart) { var d = depart; depart = null; d.cancel(); panneau.classList.remove('ps-ferme'); }
      panneau.classList.toggle('ps-ouvert', oui);
      bouton.setAttribute('aria-expanded', String(oui));
      if (oui) {
        bouton.style.display = 'none';
        // Un autre onglet a pu continuer la conversation ; dans l'appli, un autre compte ne retrouve pas celle d'avant.
        if (!enAttente && gardeSure && !etait) historique = lireConversation();
        repartirSiAutreFamille();
        filPose = false;
        majLigneRemarque();
        contenu();
        figer(true);
        ajuster();
        hauteurZone();
        fil.scrollTop = fil.scrollHeight;
        filPose = true;
        // Téléphone : le clavier ne vient pas cacher le bonjour, les questions proposées ou la conversation reprise
        // (07/12 : il s'ouvrait à chaque réouverture d'une conversation) ; il s'ouvre quand la personne touche le champ.
        // Ordinateur : on peut écrire tout de suite.
        if (!TACTILE) zone.focus();
        return;
      }
      figer(false);
      var finir = function () { bouton.style.display = ''; bouton.focus(); };
      // Fermeture en douceur (24/11) : la fenêtre est déjà « fermée » pour tout le reste (ps-ouvert retiré) ; elle
      // reste seulement dessinée 0,2 s, le temps de repartir comme elle est venue. Puis la bulle revient.
      if (!etait || !panneau.animate || !window.matchMedia || !matchMedia('(prefers-reduced-motion: no-preference)').matches) { finir(); return; }
      var plein = matchMedia('(max-width:600px)').matches;
      panneau.classList.add('ps-ferme');
      var a = depart = panneau.animate(plein
        ? [{ transform: 'none' }, { transform: 'translateY(100%)' }]
        : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(8px)' }], { duration: plein ? 200 : 160, easing: 'ease-in' });
      a.onfinish = function () { if (depart !== a) return; depart = null; panneau.classList.remove('ps-ferme'); ajuster(); finir(); };
    }

    // Aucune attente sans fin (passe réseau du 04/12) : sur une connexion qui ne répond plus, la demande est abandonnée
    // au bout de `ms` et l'écran passe à son message habituel, au lieu de tourner jusqu'à la limite du navigateur.
    function limite(ms) { if (!window.AbortController) return undefined; var c = new AbortController(); setTimeout(function () { c.abort(); }, ms); return c.signal; }

    // Conversation envoyée au serveur : sans les messages « connexion coupée » de la bulle, et les messages envoyés à
    // la suite par la personne (correction avant la réponse, question restée sans réponse) réunis en un seul, une
    // ligne chacun, le plus récent en bas : l'assistant les lit ensemble et ne répond qu'une fois.
    function pourServeur() {
      var liste = [];
      historique.forEach(function (m) {
        if (m.erreur) return;
        var d = liste[liste.length - 1];
        if (d && d.role === m.role) { d.content = (d.content + '\n' + m.content).replace(/^\n+/, ''); d.image = d.image || !!m.image; }
        else liste.push({ role: m.role, content: m.content || '', image: !!m.image });
      });
      // Question avec une image : la mention en tête (le serveur ne joint l'image qu'à un message qui la porte).
      return liste.slice(-24).map(function (m) {
        var c = m.image ? (MENTION_IMAGE + ' ' + m.content.slice(-1980)).trim() : m.content.slice(-2000);
        return { role: m.role, content: c };
      });
    }

    var enAttente = null; // demande en route : { attente: la bulle « … », controle: pour l'abandonner }
    var numero = 0;       // seule la dernière demande partie a le droit d'afficher sa réponse

    function eclairerZone() {
      zone.classList.remove('ps-vide');
      void zone.offsetWidth;
      zone.classList.add('ps-vide');
    }
    function poser(question) {
      question = question.trim();
      // Image en préparation (quelques dixièmes de seconde) : on attend qu'elle soit prête, son rond tourne déjà.
      if (imageJointe && !imageJointe.data && !imageJointe.rate) return;
      var image = imageJointe && imageJointe.data ? imageJointe : null;
      // Une photo ne part pas sans quelques mots (Tanguy, 31/12) : elle reste là, et la bulle dit quoi faire.
      if (image && !question) {
        image.sansMot = true;
        dessinerApercu();
        if (TACTILE) eclairerZone(); else zone.focus();
        return;
      }
      if (image) return poserAvecImage(question, image);
      // « Envoyer » touché sans rien d'écrit : sur ordinateur, le champ prend la main ; sur téléphone, le champ
      // s'éclaire un instant (un effet visible, sans ouvrir le clavier tout seul : Tanguy, 07/12).
      if (!question) {
        if (enAttente) return;
        if (!TACTILE) { zone.focus(); return; }
        eclairerZone();
        return;
      }
      if (repartirSiAutreFamille()) contenu(); // famille changée, chat resté ouvert
      var dernier = historique[historique.length - 1];
      // La même question renvoyée pendant l'attente (double toucher, Entrée en plus) : elle ne part pas deux fois.
      if (enAttente && dernier && dernier.role === 'user' && dernier.content === question) { zone.value = ''; hauteurZone(); brouillon(); majSaisie(); return; }
      var idees = fil.querySelector('.ps-idees');
      if (idees) idees.remove();
      ['.ps-rappel', '.ps-decl', '.ps-reessayer', '.ps-rouvrir'].forEach(function (c) { var n = fil.querySelector(c); if (n) n.remove(); });
      Array.prototype.forEach.call(fil.querySelectorAll('.ps-aller'), function (n) { n.remove(); });
      // La conversation reprend un autre jour : « Aujourd'hui » avant la nouvelle question.
      var avant = null;
      for (var k = historique.length - 1; k >= 0 && !avant; k--) if (historique[k].t) avant = historique[k].t;
      if (avant && jourDe(avant) !== jourDe(Date.now())) fil.appendChild(el('div', 'ps-jour', 'Aujourd’hui'));
      historique.push({ role: 'user', content: question, t: Date.now() });
      sauver(); // gardée tout de suite : page rechargée pendant l'attente, la question est encore dans la conversation
      ajouter('user', question);
      // Téléphone : la question est partie, le clavier se range tout seul pour qu'on voie la réponse en entier (Tanguy,
      // 07/12) ; il ne revient que si la personne touche le champ. Rangé AVANT de vider le champ : un mot encore en
      // cours de frappe est validé par le clavier en partant ; vidé avant, le clavier le remettait dans le champ et l'on
      // croyait devoir toucher « Envoyer » une 2e fois (4e passe clavier, 10/12).
      if (TACTILE && document.activeElement === zone) zone.blur();
      zone.value = '';
      hauteurZone();
      brouillon();
      demander();
    }

    // Question avec une image : même chemin, l'image part avec elle (gardée jusqu'à la réponse, pour « Réessayer »).
    function poserAvecImage(question, image) {
      if (repartirSiAutreFamille()) contenu();
      var idees = fil.querySelector('.ps-idees');
      if (idees) idees.remove();
      ['.ps-rappel', '.ps-decl', '.ps-reessayer', '.ps-rouvrir'].forEach(function (c) { var n = fil.querySelector(c); if (n) n.remove(); });
      Array.prototype.forEach.call(fil.querySelectorAll('.ps-aller'), function (n) { n.remove(); });
      var avant = null;
      for (var k = historique.length - 1; k >= 0 && !avant; k--) if (historique[k].t) avant = historique[k].t;
      if (avant && jourDe(avant) !== jourDe(Date.now())) fil.appendChild(el('div', 'ps-jour', 'Aujourd’hui'));
      var entree = { role: 'user', content: question, t: Date.now(), image: image.vignette };
      historique.push(entree);
      garderImage({ t: entree.t, type: 'image/jpeg', data: image.data });
      retirerImage();
      sauver();
      ajouter('user', question, '', false, image.vignette);
      if (TACTILE && document.activeElement === zone) zone.blur();
      zone.value = '';
      hauteurZone();
      brouillon();
      demander();
    }

    // ---------- Image jointe ----------
    var imageJointe = null; // { data, vignette } prête, { rate: true }, ou {} en préparation
    var imageEnRoute = null; // { t, type, data } : l'image de la question en attente de réponse
    // Gardée aussi dans l'onglet jusqu'à la réponse : page rechargée pendant l'attente, la question repart avec elle.
    var CLE_IMAGE = 'papote-support-image';
    try { imageEnRoute = JSON.parse(sessionStorage.getItem(CLE_IMAGE)); } catch (e) { imageEnRoute = null; }
    if (!imageEnRoute || typeof imageEnRoute.data !== 'string') imageEnRoute = null;
    function garderImage(i) {
      imageEnRoute = i;
      try { if (i) sessionStorage.setItem(CLE_IMAGE, JSON.stringify(i)); else sessionStorage.removeItem(CLE_IMAGE); } catch (e) { /* trop lourde ou navigation privée */ }
    }
    // L'image va avec la question en attente, même si la personne a ajouté un message depuis (elle se corrige).
    function imageAEnvoyer() {
      if (!imageEnRoute) return false;
      for (var i = historique.length - 1; i >= 0; i--) {
        if (historique[i].erreur) continue;
        if (historique[i].role !== 'user') return false;
        if (historique[i].t === imageEnRoute.t) return true;
      }
      return false;
    }
    var tourImage = 0;
    function ouvrirImage(fichier) {
      if (window.createImageBitmap) {
        return createImageBitmap(fichier, { imageOrientation: 'from-image' }).catch(function () { return parBalise(fichier); });
      }
      return parBalise(fichier);
    }
    function parBalise(fichier) {
      return new Promise(function (ok, ko) {
        var url = URL.createObjectURL(fichier);
        var img = new Image();
        img.onload = function () { ok(img); setTimeout(function () { URL.revokeObjectURL(url); }, 1000); };
        img.onerror = function () { URL.revokeObjectURL(url); ko(new Error('illisible')); };
        img.src = url;
      });
    }
    function enJpeg(image, cote, qualite) {
      var l = image.width, h = image.height;
      if (!l || !h) throw new Error('illisible');
      var k = Math.min(1, cote / Math.max(l, h));
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(l * k));
      c.height = Math.max(1, Math.round(h * k));
      var ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(image, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', qualite);
    }
    function reduireImage(fichier) {
      return ouvrirImage(fichier).then(function (image) {
        var grande = enJpeg(image, IMAGE_COTE, 0.85);
        var vignette = enJpeg(image, VIGNETTE_COTE, 0.7);
        if (image.close) image.close();
        if (grande.indexOf('data:image/jpeg;base64,') !== 0) throw new Error('illisible');
        return { data: grande.split(',')[1], vignette: vignette };
      });
    }
    function dessinerApercu() {
      apercu.textContent = '';
      apercu.hidden = !imageJointe;
      if (!imageJointe) { majSaisie(); return; }
      var v = el('div', 'ps-vignette' + (imageJointe.data || imageJointe.rate ? '' : ' ps-prepare'));
      if (imageJointe.vignette) v.style.backgroundImage = 'url("' + imageJointe.vignette + '")';
      var mot = el('span', imageJointe.rate || imageJointe.sansMot ? 'ps-rate' : '');
      mot.setAttribute('role', 'status');
      if (imageJointe.rate) { mot.appendChild(el('b', '', 'Cette image ne s’ouvre pas.')); mot.appendChild(document.createTextNode('Choisissez-en une autre.')); }
      else if (imageJointe.sansMot) { mot.appendChild(el('b', '', 'Écrivez votre question')); }
      else if (imageJointe.data) { mot.appendChild(el('b', '', 'Et votre question ?')); }
      else mot.appendChild(el('b', '', 'Préparation de l’image…'));
      var retirer = el('button', '', imageJointe.rate ? 'Choisir' : 'Retirer');
      retirer.type = 'button';
      retirer.onclick = imageJointe.rate ? function () { choisirImage(); } : function () { retirerImage(); };
      apercu.appendChild(v);
      apercu.appendChild(mot);
      apercu.appendChild(retirer);
      majSaisie();
      enBas();
    }
    function retirerImage() { tourImage++; imageJointe = null; dessinerApercu(); }
    function choisirImage() {
      var champ = el('input');
      champ.type = 'file';
      champ.accept = 'image/*';
      champ.style.display = 'none';
      champ.onchange = function () {
        var fichier = champ.files && champ.files[0];
        champ.remove();
        if (!fichier) return;
        var moi = ++tourImage;
        imageJointe = {};
        dessinerApercu();
        reduireImage(fichier).then(function (p) {
          if (moi !== tourImage) return;
          imageJointe = p;
          dessinerApercu();
        }, function () {
          if (moi !== tourImage) return;
          imageJointe = { rate: true };
          dessinerApercu();
        });
      };
      document.body.appendChild(champ);
      champ.click();
    }
    joindre.onclick = function () { choisirImage(); };

    // Demande la réponse à la conversation telle qu'elle est. Si une demande est déjà en route (la personne vient
    // d'ajouter un message pour se corriger), elle est abandonnée : une seule réponse, qui tient compte de tout.
    // Appli iPhone : avant le premier envoi à l'IA, dire qui la fait tourner et ce qui part, et attendre le oui. Règle
    // d'Apple 5.1.2(i) : accord explicite avant de confier des données à l'IA d'une autre société, la page de
    // confidentialité ne suffit pas. Une fois par compte et par téléphone ; ailleurs (site, navigateur, Android), rien.
    var CLE_ACCORD_IA = 'papote-ia-accord';
    function accordManque() {
      if (PAGE !== 'appli' || !window.PapoteiOS) return false;
      try { return localStorage.getItem(CLE_ACCORD_IA) !== '1' && !accordIci; } catch (e) { return !accordIci; }
    }
    var accordIci = false; // mémoire du téléphone indisponible : vaut jusqu'à la fermeture
    function demanderAccord() {
      var deja = fil.querySelector('.ps-accord');
      if (deja) deja.remove();
      var c = el('div', 'ps-accord');
      c.setAttribute('role', 'group');
      c.appendChild(el('strong', '', 'Une IA va vous répondre'));
      var p = el('p', '', 'Vos questions, vos images et l’état de la tablette et de l’abonnement sont envoyés à Anthropic, la société qui fournit cette IA. ');
      var lien = el('a', '', 'Confidentialité');
      lien.href = 'https://mapapote.fr/confidentialite.html';
      lien.target = '_blank';
      lien.rel = 'noopener';
      p.appendChild(lien);
      c.appendChild(p);
      var oui = el('button', 'ps-aller', 'Accepter');
      oui.type = 'button';
      oui.onclick = function () {
        accordIci = true;
        try { localStorage.setItem(CLE_ACCORD_IA, '1'); } catch (e) { /* vaut jusqu'à la fermeture */ }
        c.remove();
        demander();
      };
      var non = el('button', 'ps-aller ps-ecrire', 'Écrire plutôt à l’équipe');
      non.type = 'button';
      non.onclick = function () {
        historique.push({ role: 'assistant', content: 'Remplissez la petite demande juste en dessous : l’équipe Papote vous répond sous 48 h.', contact: true, contactOuvert: true, t: Date.now() });
        sauver();
        contenu(true);
        enBas();
      };
      c.appendChild(oui);
      c.appendChild(non);
      fil.appendChild(c);
      enBas();
    }

    function demander() {
      if (accordManque()) { demanderAccord(); return; }
      var n = ++numero;
      var actuelle = function () { return n === numero; };
      if (enAttente) {
        enAttente.attente.remove();
        if (enAttente.controle) enAttente.controle.abort();
      }
      // Bulle « … » : trois points qui montent et descendent tant que la réponse se prépare (quelques secondes),
      // comme dans une messagerie ; sans texte, pour qu'on voie qu'il se passe quelque chose (Tanguy, 28/10).
      var avecImage = imageAEnvoyer();
      var attente = etapesDAttente();
      var moi = enAttente = { attente: attente, controle: null };
      majSaisie();
      var corps = { messages: pourServeur(), page: PAGE, declaration: !!window.PapoteDeclaration, etapes: true };
      if (avecImage) corps.image = { type: imageEnRoute.type, data: imageEnRoute.data };
      // Appli ouverte depuis l'écran d'accueil : les étapes données par le chat (autorisations, installation) ne sont
      // pas les mêmes que dans le navigateur. Le navigateur lui-même est lu par le serveur dans la demande.
      try {
        if (navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches) corps.installee = true;
      } catch (e) { /* vieux navigateur */ }
      entetesCompte()
        .then(function (compte) {
          if (!actuelle()) throw new Error('remplacée');
          if (compte.famille) corps.famille = compte.famille;
          // Le serveur répond en 60 s au plus : au-delà, la connexion ne répond plus, les trois points ne restent pas.
          // La lecture de la réponse compte aussi : elle arrive en plusieurs morceaux, la coupure peut tomber au milieu.
          var appeler = function () {
            if (!actuelle()) return Promise.reject(new Error('remplacée'));
            var c = window.AbortController ? new AbortController() : null;
            moi.controle = c;
            if (c) setTimeout(function () { c.abort(); }, 65000);
            return fetch(API, { method: 'POST', headers: compte.entetes, body: JSON.stringify(corps), signal: c ? c.signal : undefined })
              .then(function (r) { return lireReponse(r, attente); });
          };
          // Téléphone passé sur une autre appli (ou verrouillé) pendant l'attente : il coupe la demande. Ce n'est pas
          // une panne : un nouvel essai, un seul, quand la personne revient, au lieu de « Je suis indisponible ».
          var cachee = document.visibilityState === 'hidden';
          var noter = function () { if (document.visibilityState === 'hidden') cachee = true; };
          document.addEventListener('visibilitychange', noter);
          var fin = function () { document.removeEventListener('visibilitychange', noter); };
          return appeler().then(function (d) { fin(); return d; }, function (e) {
            fin();
            if (!cachee || !actuelle()) throw e;
            return new Promise(function (ok) {
              var retour = function () {
                if (document.visibilityState !== 'visible') return;
                document.removeEventListener('visibilitychange', retour);
                ok();
              };
              document.addEventListener('visibilitychange', retour);
              retour();
            }).then(function () { attente.reprendre(); return appeler(); });
          });
        })
        // Réponse illisible du serveur : « indisponible ». Pas de réponse du tout (connexion coupée ou qui ne répond
        // plus) : on dit que c'est la connexion (Tanguy, 04/12).
        .catch(function () { return { coupure: true }; })
        .then(function (d) {
          // La page s'en va (rechargement, autre page, onglet fermé) : Safari coupe la demande AVANT de quitter la page,
          // et avant même de le dire (pagehide). Une coupure n'est donc notée qu'une demi-seconde plus tard : si la
          // page est partie entre-temps, rien n'est écrit, et la question repartira toute seule au retour.
          if (!d.coupure) return d;
          return new Promise(function (ok) { setTimeout(function () { ok(d); }, 500); });
        })
        .then(function (d) {
          if (!actuelle()) return; // une demande plus récente est partie : c'est sa réponse qui s'affichera
          if (d.coupure && partie) { moi.morte = true; return; }
          if (repartirSiAutreFamille()) { if (panneau.classList.contains('ps-ouvert')) contenu(); return; }
          // Une remarque s'écrit pendant ce temps : la réponse se pose au-dessus, la carte ne bouge pas sous les doigts.
          var carte = carteOuverte();
          var hautCarte = carte ? carte.getBoundingClientRect().top : 0;
          enAttente = null;
          attente.remove();
          var entree;
          if (d.reponse) {
            dejaRepondu = true;
            if (avecImage && !d.panne) garderImage(null); // l'image a été lue : elle ne repart plus
            entree = { role: 'assistant', content: String(d.reponse), t: Date.now() };
            if (d.contact) entree.contact = true;
            // Panne de l'IA, dite par le serveur : comme un message de la bulle, il ne repart pas vers l'assistant.
            if (d.panne === true) entree.erreur = true;
            if (d.contact && typeof d.motif === 'string') entree.motif = d.motif;
            if (Array.isArray(d.actions) && d.actions.length) entree.actions = d.actions.slice(0, 2);
            if (Array.isArray(d.choix) && d.choix.length) entree.choix = d.choix.slice(0, 2);
            if (typeof d.remarque === 'string' && d.remarque.trim()) entree.remarque = d.remarque.trim().slice(0, 800);
          } else {
            // Ce message vient de la bulle, pas de l'assistant : il n'est pas renvoyé au serveur (erreur).
            // Papote lui-même en panne (pas la connexion) : « Réessayer » et « Nous écrire » (Tanguy 23/12).
            // Danger possible : ce qui se passe, puis le 15, sans inviter à attendre (Tanguy 29/12).
            var constat = d.coupure ? 'La connexion semble coupée.' : 'Je suis indisponible pour le moment.';
            entree = { role: 'assistant', erreur: true, t: Date.now(), content: constat + (parleDeDanger() ? parleDeDanger()
              : d.coupure ? '' : ' Par e-mail, nous répondons sous 48 h.') };
            if (!d.coupure) entree.indispo = true;
          }
          historique.push(entree);
          if (carte) filPose = false; // aucun glissement
          var bulle = ajouter('assistant', entree.contact ? sansRenvoi(entree.content) : entree.content, 'ps-sur-place', true);
          sauver();
          majSaisie();
          grandir(bulle);
          suites(entree);
          if (carte) {
            while (carte.nextSibling) fil.insertBefore(carte.nextSibling, carte);
            var ecart = carte.getBoundingClientRect().top - hautCarte;
            // Il y avait de la place sous la carte : elle la garde, sinon le fil ne peut pas défiler assez.
            var manque = ecart - (fil.scrollHeight - fil.clientHeight - fil.scrollTop);
            if (manque > 0) carte.style.marginBottom = Math.ceil(manque) + 'px';
            fil.scrollTop += ecart;
            filPose = true;
          } else montrer(bulle);
          // Téléphone : le clavier ne remonte pas tout seul sur la réponse (il s'est rangé à l'envoi de la question).
          if (!carte && !entree.contact && !TACTILE) zone.focus();
          // Les boutons proposés sous la réponse arrivent en fondu quand elle a fini de s'écrire, pas avant elle.
          for (var suite = bulle.nextElementSibling; suite && suite !== carte; suite = suite.nextElementSibling) {
            suite.classList.add('ps-suite');
            suite.style.animationDelay = bulle.psFin + 'ms';
          }
        });
    }

    var partie = false; // la page est en train d'être quittée
    window.addEventListener('pagehide', function () { partie = true; });
    // Page rendue telle quelle par le navigateur (retour arrière) : la demande coupée au départ est reposée.
    window.addEventListener('pageshow', function () {
      partie = false;
      if (!enAttente || !enAttente.morte) return;
      enAttente.attente.remove();
      enAttente = null;
      majSaisie();
      if (panneau.classList.contains('ps-ouvert')) contenu();
    });

    // Message commencé, pas encore envoyé : gardé si la page recharge ou si on passe sur une autre page du site.
    function brouillon() {
      try {
        if (zone.value) sessionStorage.setItem(CLE_BROUILLON, zone.value); else sessionStorage.removeItem(CLE_BROUILLON);
      } catch (e) { /* navigation privée */ }
    }
    try { zone.value = sessionStorage.getItem(CLE_BROUILLON) || ''; } catch (e) { /* navigation privée */ }
    // Le champ grandit avec le texte, jusqu'à cinq lignes, puis défile (avant : une seule ligne visible, 07/12).
    function hauteurZone() {
      // Texte collé plus long que la zone : le navigateur coupe la fin sans rien dire, la bulle le dit.
      var plein = zone.value.length >= zone.maxLength;
      note.firstChild.textContent = plein ? 'Message trop long : la fin a été coupée. Envoyez-le en deux fois.' : NOTE;
      note.classList.toggle('ps-plein', plein);
      zone.style.height = 'auto';
      if (zone.value) zone.style.height = Math.min(zone.scrollHeight + 2, 132) + 'px';
      zone.style.overflowY = zone.scrollHeight > 132 ? 'auto' : 'hidden';
      finZone();
    }
    // Message plus long que la zone : la fin du texte reste à l'écran tant que l'on écrit à la fin (le curseur y est,
    // ou la zone n'a pas la main). Curseur remonté dans le texte pour corriger un mot : on ne touche à rien.
    function finZone() {
      if (zone.scrollHeight <= zone.clientHeight + 1) return;
      var aLaFin = document.activeElement !== zone || zone.selectionStart == null || zone.selectionStart >= zone.value.length - 1;
      if (aLaFin) zone.scrollTop = zone.scrollHeight;
    }
    zone.addEventListener('input', function () {
      if (imageJointe && imageJointe.sansMot && zone.value.trim()) { imageJointe.sansMot = false; dessinerApercu(); }
      brouillon(); majSaisie(); hauteurZone();
    });
    // La conversation a changé dans un autre onglet : celui-ci la suit, sauf pendant une attente ou un formulaire.
    window.addEventListener('storage', function (e) {
      if (e.key !== CLE || enAttente) return;
      if (fil.querySelector('.ps-rappel,.ps-decl')) return;
      var avant = historique, sienne = familleGardee;
      historique = lireConversation();
      // L'autre onglet est sur une autre famille : sa conversation ne s'affiche pas ici.
      if (PAGE === 'appli' && autreFamille()) { historique = avant; familleGardee = sienne; return; }
      if (panneau.classList.contains('ps-ouvert')) contenu(true);
    });

    // Venu du site avec un écran demandé : on attend que l'appli sache l'ouvrir (personne connectée), sans rien
    // afficher par-dessus.
    (function attendreEcran(essais) {
      var s = ecranEnAttente();
      if (!s) return;
      var fait = false;
      try { fait = typeof window.papoteAller === 'function' && window.papoteAller(s.ecran) === true; } catch (e) { fait = false; }
      if (fait) {
        try { localStorage.removeItem(CLE_SUITE); } catch (e) { /* rien */ }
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
    // Pas pendant le chargement (Tanguy, 08/12 : le site s'ouvrait « de manière brusque », la conversation déjà en plein
    // écran avant même d'avoir vu la page) : la page s'affiche d'abord, puis le chat monte en douceur.
    if (/(^|[#&])aide(&|$)/.test(location.hash || '')) {
      var arriver = function () { setTimeout(function () { if (!panneau.classList.contains('ps-ouvert')) ouvrir(true); }, 600); };
      if (document.readyState === 'complete') arriver(); else window.addEventListener('load', arriver);
    }
    // L'appli peut ouvrir le chat avec une demande déjà envoyée (« Besoin d'aide ? », Tanguy, 24/11) : la personne
    // n'a pas à retaper ce qu'elle vient de voir. La même demande n'est pas posée deux fois de suite.
    window.papoteChat = { estOuvert: function () { return panneau.classList.contains('ps-ouvert'); }, fermer: function () { ouvrir(false); },
    // Retour du téléphone (Tanguy, 17/12) : la demande à l'équipe ouverte se referme d'abord (le bouton « Contacter
    // l'équipe » revient, ce qui était rempli est gardé) ; sinon la fenêtre du chat se ferme.
    retour: function () { if (!fermerContact()) ouvrir(false); },
    // « Donner mon avis » de l'e-mail d'un mois (l'appli, ?avis=1) : la bulle s'ouvre sur la carte « Votre remarque ou
    // idée ». Renvoie false si la carte ne peut pas s'afficher (appli pas à jour, pas connecté).
    remarque: function (texte, origine) {
      if (!remarquePossible()) return false;
      ouvrir(true);
      return ouvrirRemarque(texte, origine);
    },
    // « Un gros problème avec la tablette ? » de la page Aide de l'appli (ap59, 21/12) : la demande à l'équipe s'ouvre
    // tout droit sur ce sujet. Renvoie false si elle ne peut pas (appli pas à jour, pas connecté) : l'appli pose alors
    // la question à l'assistant.
    // Rangée dans la conversation comme une main passée par l'assistant : elle survit au bonjour, à la fermeture et au
    // retour, comme une demande ouverte par « Contacter l'équipe ».
    contacter: function (motif) {
      if (!declarationPossible() || enAttente) return false;
      // D'abord l'ouverture habituelle : conversation relue (autre onglet) et remise à zéro si la famille a changé.
      if (!panneau.classList.contains('ps-ouvert')) ouvrir(true);
      var dernier = historique[historique.length - 1];
      // Question restée sans réponse : on ne la recouvre pas (l'appli la pose alors à l'assistant).
      if (dernier && dernier.role === 'user') return false;
      if (!(dernier && dernier.contact && dernier.contactOuvert && dernier.motif === motif)) {
        if (dernier && dernier.contact) dernier.contactOuvert = false;
        // Début reconnu par le serveur comme une main déjà passée (support.js, PHRASES_AVANT).
        historique.push({ role: 'assistant', content: 'Remplissez la petite demande juste en dessous : l\u2019équipe Papote s\u2019en occupe et vous répond sous 48 h.', contact: true, contactOuvert: true, motif: motif, motifForce: true, t: Date.now() });
        sauver();
        contenu(true);
      }
      // On lit la demande depuis son titre (pas depuis son bas, où le fil se pose d'habitude).
      setTimeout(function () {
        var c = fil.querySelector('.ps-decl');
        if (c) fil.scrollTop += c.getBoundingClientRect().top - fil.getBoundingClientRect().top - 12;
      }, 60);
      return true;
    },
    ouvrir: function (question) {
      ouvrir(true);
      if (typeof question !== 'string' || !question.trim()) return;
      var dernierePosee = null;
      for (var i = historique.length - 1; i >= 0; i--) if (historique[i].role === 'user') { dernierePosee = historique[i].content; break; }
      if (dernierePosee !== question.trim()) poser(question.slice(0, 300));
    },
    // Déconnexion ou retrait de la famille (l'appli l'appelle, passe sécurité du 04/12) : la conversation, la demande
    // en route, le texte en cours et les coordonnées du formulaire de rappel quittent ce téléphone. Sans ça, la
    // personne suivante sur ce téléphone (ou le proche retiré) relisait ce que l'assistant avait dit de la tablette
    // et de l'abonnement de la famille, jusqu'à 7 jours après.
    oublier: function () {
      numero++; // la réponse d'une demande encore en route ne s'affichera pas
      if (enAttente) {
        enAttente.attente.remove();
        if (enAttente.controle) enAttente.controle.abort();
        enAttente = null;
      }
      historique = [];
      garderImage(null);
      retirerImage();
      sauver();
      contact = null;
      suite = null;
      accordIci = false;
      rappel = null;
      [CLE_CONTACT, CLE_SUITE, CLE_ACCORD_IA].forEach(function (c) { try { localStorage.removeItem(c); } catch (e) { /* rien */ } });
      // Demande et remarque commencées (réponses, mots, photos) : même règle.
      if (window.PapoteDeclaration && window.PapoteDeclaration.oublierRemarque) window.PapoteDeclaration.oublierRemarque();
      ['papote-support-demande', 'papote-support-remarque'].forEach(function (c) { try { sessionStorage.removeItem(c); } catch (e) { /* rien */ } });
      zone.value = '';
      hauteurZone();
      brouillon();
      if (panneau.classList.contains('ps-ouvert')) ouvrir(false);
      fil.textContent = '';
      majSaisie();
    } };
    fermer.onclick = function () { ouvrir(false); };
    panneau.addEventListener('keydown', function (e) { if (e.key === 'Escape') ouvrir(false); });
    saisie.onsubmit = function (e) { e.preventDefault(); poser(zone.value); };
    zone.addEventListener('keydown', function (e) {
      // Entrée qui sert à valider un mot en cours au clavier (isComposing, touche 229) : rien ne part (7e passe clavier).
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); poser(zone.value); }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
  else demarrer();
})();
