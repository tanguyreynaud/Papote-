// Déclaration guidée dans la bulle d'aide de l'appli famille (chantier 3 du chat, 18/11/2026).
// Chargé par chat-support.js, seulement dans l'appli (la personne est connectée). Quand l'assistant passe la main,
// la bulle montre cette petite demande au lieu de « laissez votre téléphone et votre e-mail » :
//   1. ce qui se passe (chargeur, écran, tablette abîmée, vol ou perte, colis, panne, données, autre) ;
//   2. deux questions à toucher, un mot si besoin, et 1 à 3 photos (appareil photo ou galerie), réduites ici
//      avant l'envoi. Photo obligatoire pour l'écran, la tablette abîmée et le colis ;
//   3. un seul envoi à declarationChat (functions/declaration.js) avec le jeton de l'appli : la demande arrive
//      dans l'admin avec l'état de la tablette, et par e-mail à l'équipe, photos jointes.
// Gestes : double appui = un seul envoi (bouton bloqué + même clé côté serveur) ; coupure réseau = « Réessayer »
// avec la même clé, rien n'est perdu ni envoyé deux fois. Le formulaire en cours (réponses, photos) reste si on
// ferme puis rouvre la bulle. Aucune boîte confirm/alert.
// Interface avec l'appli : window.papoteJeton() → Promise<jeton|null>, window.papoteFamille() → id de la famille.
(function () {
  if (window.PapoteDeclaration) return;

  var API = 'https://europe-west1-papote-famille.cloudfunctions.net/declarationChat';
  var MAX_PHOTOS = 3;
  var DELAI = 'Nous vous répondons sous 48\u00a0h, par téléphone ou par e\u2011mail.';
  var COTE_MAX = 1600; // px : assez pour voir une fissure, léger à envoyer (≈ 200 à 400 Ko)

  // q : questions à toucher (multi = plusieurs réponses possibles, seul = la réponse qui ne se cumule pas) ; t : champ texte facultatif ;
  // conseil : phrase sous une réponse ; photoSi : réponse qui rend la photo obligatoire, avec son titre et son rappel ;
  // photo : 'oui' obligatoire, 'non' pas de photo, sinon facultative ; aide : phrase sous les photos.
  var MOTIFS = [
    { id: 'chargeur', libelle: 'Chargeur perdu ou abîmé', photo: 'facultative',
      q: [
        { titre: 'Le chargeur est…', choix: ['Perdu', 'Abîmé (câble ou prise)', 'Il ne charge plus'] },
        { titre: 'Avez-vous essayé un autre chargeur USB-C, celui d’un téléphone par exemple ?', choix: ['Oui, ça ne charge toujours pas', 'Je n’en ai pas', 'Pas encore'],
          conseil: { 'Pas encore': 'Essayez d’abord : n’importe quel chargeur et câble USB-C convient, et cela règle presque toujours le problème.' } },
      ] },
    { id: 'ecran', libelle: 'Écran fissuré ou cassé', photo: 'oui', aide: 'Photographiez l’écran en entier, puis la fissure de près.',
      q: [
        { titre: 'Que s’est-il passé ?', choix: ['Une chute', 'Un choc', 'Je ne sais pas'] },
        { titre: 'La tablette marche-t-elle encore ?', choix: ['Oui, normalement', 'Oui, mais l’écran répond mal', 'Non, écran noir'] },
      ] },
    { id: 'casse', libelle: 'Tablette abîmée (coque, socle, bouton)', photo: 'oui', aide: 'Photographiez la tablette en entier, puis ce qui est abîmé.',
      q: [
        { titre: 'Qu’est-ce qui est abîmé ?', choix: ['La coque ou le dos', 'Le socle', 'Un bouton', 'Autre chose'] },
        { titre: 'La tablette marche-t-elle encore ?', choix: ['Oui, normalement', 'Oui, mais pas bien', 'Non'] },
      ] },
    { id: 'vol', libelle: 'Tablette volée ou perdue', photo: 'facultative',
      // Volée avec un dépôt de plainte : moins cher que perdue (Tanguy, 29/12 ; conditions de vente, article 9). Plainte
      // pas encore déposée : la demande part tout de suite (tablette bloquée), la photo suit dans une 2e demande.
      q: [
        { titre: 'Que s’est-il passé ?', choix: ['Elle est perdue', 'Elle a été volée, j’ai porté plainte', 'Elle a été volée, pas encore de plainte'],
          conseil: { 'Elle a été volée, pas encore de plainte': 'Envoyez déjà cette demande. Dès que vous avez porté plainte, revenez ici nous envoyer la photo du document : le remplacement vous coûtera moins cher.' },
          photoSi: { 'Elle a été volée, j’ai porté plainte': { titre: 'Photo de votre dépôt de plainte', rappel: 'Ajoutez la photo de votre dépôt de plainte.' } } },
        { titre: 'Depuis quand ?', choix: ['Aujourd’hui', 'Cette semaine', 'Plus longtemps'] },
      ], t: 'Où était-elle ? (facultatif)' },
    { id: 'colis', libelle: 'Colis abîmé ou incomplet', photo: 'oui', aide: 'Photographiez le colis, puis ce qui est abîmé ou ce qui reste dans le carton.',
      q: [
        { titre: 'Qu’est-ce qui ne va pas ?', choix: ['Le carton est abîmé', 'Il manque quelque chose', 'La tablette est abîmée'], multi: true },
      ], t: 'Que manque-t-il ? (facultatif)' },
    { id: 'panne', libelle: 'Panne, malgré les essais', photo: 'facultative', aide: 'Une photo de l’écran peut nous aider.',
      q: [
        { titre: 'Qu’est-ce qui ne marche pas ?', choix: ['Écran noir', 'Elle ne charge plus', 'Les appels', 'Les photos n’arrivent pas', 'Autre chose'] },
        { titre: 'Qu’avez-vous déjà essayé ?', choix: ['Redémarrer depuis l’appli', 'Un autre chargeur', 'Appui long sur le bouton d’allumage', 'Rien encore'], multi: true, seul: 'Rien encore' },
      ] },
    // 17/12 (Tanguy) : cinq sujets de plus, rangés par catégorie (CATEGORIES ci-dessous).
    { id: 'appels', libelle: 'Les appels ne passent pas', photo: 'facultative', aide: 'Une photo de l’écran de la tablette ou de votre téléphone peut nous aider.',
      q: [
        { titre: 'Quels appels ?', choix: ['Quand j’appelle la tablette', 'Quand la tablette m’appelle', 'Les deux'] },
        { titre: 'Que se passe-t-il ?', choix: ['Ça ne sonne pas', 'Pas d’image', 'Pas de son', 'Ça coupe', 'Autre chose'], multi: true },
      ] },
    { id: 'photos', libelle: 'Les photos ou messages n’arrivent pas', photo: 'facultative', aide: 'Une photo de l’écran de la tablette peut nous aider.',
      q: [
        { titre: 'Qu’est-ce qui n’arrive pas ?', choix: ['Les photos', 'Les vidéos', 'Les messages', 'Les rappels'], multi: true },
        { titre: 'Depuis quand ?', choix: ['Aujourd’hui', 'Quelques jours', 'Plus longtemps'] },
      ] },
    { id: 'paiement', libelle: 'Un prélèvement ou une facture', photo: 'non',
      q: [
        { titre: 'Il s’agit de…', choix: ['Un prélèvement en trop', 'Un prélèvement refusé', 'Une facture', 'Autre chose'] },
      ], t: 'Date ou montant (facultatif)' },
    { id: 'arreter', libelle: 'Arrêter, renvoyer la tablette', photo: 'non',
      q: [
        { titre: 'Vous souhaitez…', choix: ['Arrêter l’abonnement', 'Renvoyer la tablette', 'Une question sur le retour'] },
      ] },
    { id: 'connexion', libelle: 'Je n’arrive pas à me connecter', photo: 'facultative', aide: 'Une capture de l’écran qui bloque peut nous aider.',
      q: [
        { titre: 'Que se passe-t-il ?', choix: ['L’e-mail de connexion n’arrive pas', 'Le lien ne marche pas', 'Je suis déconnecté à chaque fois', 'Autre chose'] },
      ] },
    { id: 'donnees', libelle: 'Mes données personnelles', photo: 'non',
      q: [
        { titre: 'Vous souhaitez…', choix: ['Recevoir une copie de mes données', 'Corriger mes données', 'Effacer mes données', 'Autre chose'] },
      ] },
    { id: 'autre', libelle: 'Autre demande', photo: 'facultative', q: [], messageObligatoire: true },
  ];
  // Deux étapes (Tanguy, 17/12 : « la liste est un peu longue ») : la catégorie, puis le détail. « Autre demande » en lien.
  var CATEGORIES = [
    { id: 'tablette', libelle: 'La tablette', motifs: ['ecran', 'casse', 'panne', 'vol'] },
    { id: 'appels-photos', libelle: 'Appels et photos', motifs: ['appels', 'photos'] },
    { id: 'colis', libelle: 'Colis et matériel', motifs: ['colis', 'chargeur'] },
    { id: 'abonnement', libelle: 'Abonnement et paiement', motifs: ['paiement', 'arreter'] },
    { id: 'compte', libelle: 'Mon compte', motifs: ['connexion', 'donnees'] },
  ];
  function categorieDe(motif) {
    for (var i = 0; i < CATEGORIES.length; i++) if (CATEGORIES[i].motifs.indexOf(motif) >= 0) return CATEGORIES[i];
    return null;
  }

  // Dessin du cadre (Tanguy, 10/12) : aucun emoji ni élément du téléphone, une touche de bleu, rien de brusque.
  // Pictogrammes au trait, dessinés ici (mêmes sur tous les téléphones).
  var IMG = {
    appareil: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.2-1.9h6.2L16.3 7h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="12.8" r="3.4"/></svg>',
    galerie: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="2.2"/><circle cx="9" cy="10" r="1.4"/><path d="M4.6 17.2l4.6-4.4 3.3 3 2.6-2.3 4.3 3.9"/></svg>',
    croix: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    ampoule: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z"/></svg>',
    coche: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  };

  var css = '' +
    '.ps-decl{align-self:stretch;display:flex;flex-direction:column;gap:1rem;background:var(--ps-carte);border:1px solid var(--ps-indigo);border-radius:16px;padding:1rem}' +
    '.ps-decl h3{margin:0;font:700 1.1rem/1.25 "Bricolage Grotesque","Segoe UI",system-ui,sans-serif;overflow-wrap:anywhere}' +
    '.ps-decl p{margin:0}' +
    '.ps-decl button{font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}' +
    // En-tête : le sujet choisi à gauche, « Changer » en petite pastille à droite (plus de lien souligné).
    '.ps-decl .ps-d-tete{display:flex;align-items:center;gap:.7rem}' +
    '.ps-decl .ps-d-tete>div{flex:1;min-width:0;display:flex;flex-direction:column;gap:.1rem}' +
    '.ps-decl .ps-d-sur{font-size:.8rem;color:var(--ps-gris)}' +
    '.ps-decl .ps-d-changer{flex:none;min-height:44px;border:0;background:none;padding:0;display:flex;align-items:center}' +
    '.ps-decl .ps-d-changer span{display:block;border:1px solid var(--ps-ligne);background:var(--ps-fond);color:var(--ps-indigo-fonce);border-radius:999px;padding:.35rem .85rem;font-size:.9rem;font-weight:700;line-height:1.2;transition:background-color .15s,border-color .15s}' +
    '.ps-decl .ps-d-changer:disabled{opacity:.5;cursor:default}' +
    '.ps-decl .ps-d-changer:not(:disabled):active span{background:var(--ps-doux);border-color:var(--ps-indigo)}' +
    '.ps-decl .ps-d-motifs,.ps-decl .ps-d-choix{display:flex;flex-direction:column;gap:.4rem}' +
    // Choix les uns sous les autres, tous de la même largeur (boutons de même taille, faciles à toucher).
    '.ps-decl .ps-d-motifs button,.ps-decl .ps-d-choix button{min-height:44px;display:flex;align-items:center;justify-content:space-between;gap:.6rem;text-align:left;border:1px solid var(--ps-ligne);background:var(--ps-fond);color:var(--ps-texte);border-radius:12px;padding:.5rem .8rem;font-size:1rem;overflow-wrap:anywhere;transition:background-color .15s,border-color .15s,box-shadow .15s}' +
    '.ps-decl .ps-d-motifs button:active,.ps-decl .ps-d-choix button:active{background:var(--ps-doux)}' +
    '.ps-decl .ps-d-trois,.ps-decl .ps-d-paires{display:grid;grid-template-columns:repeat(3,1fr)}.ps-decl .ps-d-paires{grid-template-columns:1fr 1fr}.ps-decl .ps-d-trois button{justify-content:center;text-align:center;padding:.5rem .2rem;font-size:.9rem;line-height:1.2;overflow-wrap:normal}.ps-decl .ps-d-trois button svg{display:none}' +
    // Réponse choisie : fond bleu très clair, liseré bleu et coche. Le texte ne change pas de graisse (rien ne bouge).
    '.ps-decl .ps-d-choix button svg{flex:none;color:var(--ps-indigo);opacity:0;transition:opacity .15s}' +
    '.ps-decl .ps-d-choix button[aria-pressed=true]{background:var(--ps-doux);border-color:var(--ps-indigo);box-shadow:inset 0 0 0 1px var(--ps-indigo);color:var(--ps-indigo-fonce)}' +
    '.ps-decl .ps-d-choix button[aria-pressed=true] svg{opacity:1}' +
    '.ps-decl fieldset{border:0;margin:0;padding:0;display:flex;flex-direction:column;gap:.45rem;min-width:0}' +
    '.ps-decl legend,.ps-decl .ps-d-champ>span{padding:0;margin:0 0 .45rem;font-weight:700;font-size:1rem;line-height:1.35;color:var(--ps-texte)}' +
    '.ps-decl .ps-d-opt{font-weight:400;font-size:.9rem;color:var(--ps-gris)}' +
    '.ps-decl .ps-d-conseil{background:var(--ps-doux);border-radius:10px;padding:.55rem .7rem;font-size:.95rem}' +
    '.ps-decl .ps-d-conseil[hidden]{display:none}' +
    '.ps-decl label.ps-d-champ{display:flex;flex-direction:column}' +
    '.ps-decl .ps-d-champ>span{margin-bottom:.45rem}' +
    '.ps-decl textarea,.ps-decl input[type=text]{border:1px solid var(--ps-ligne);border-radius:12px;padding:.6rem .7rem;font:inherit;font-weight:400;font-size:1.05rem;line-height:1.4;color:var(--ps-texte);background:var(--ps-fond);resize:none;min-width:0;transition:border-color .15s,box-shadow .15s}' +
    '.ps-panneau .ps-decl textarea:focus,.ps-panneau .ps-decl textarea:focus-visible,.ps-panneau .ps-decl input[type=text]:focus{outline:0;border-color:var(--ps-indigo);box-shadow:0 0 0 3px var(--ps-doux)}' +
    '.ps-decl .ps-d-photos{display:flex;flex-direction:column;gap:.55rem}' +
    '.ps-decl .ps-d-vignettes{display:flex;flex-wrap:wrap;gap:.5rem}' +
    '.ps-decl .ps-d-vignettes:empty{display:none}' +
    '.ps-decl .ps-d-vignette{position:relative;width:80px;height:80px;border-radius:12px;overflow:hidden;background:var(--ps-doux);flex:none}' +
    '.ps-decl .ps-d-vignette img{width:100%;height:100%;object-fit:cover;display:block}' +
    // Croix de la vignette : petite pastille, mais tout le coin (44 px) se touche.
    '.ps-decl .ps-d-vignette button{position:absolute;top:0;right:0;width:44px;height:44px;border:0;background:none;padding:5px;display:flex;align-items:flex-start;justify-content:flex-end;color:#fff}' +
    '.ps-decl .ps-d-vignette button span{width:26px;height:26px;border-radius:50%;background:rgba(36,33,47,.72);display:flex;align-items:center;justify-content:center}' +
    '.ps-decl .ps-d-vignette.ps-d-prepa{display:flex;align-items:center;justify-content:center}' +
    '.ps-decl .ps-d-vignette.ps-d-prepa::before{content:"";width:1.3rem;height:1.3rem;border-radius:50%;border:2px solid #fff;border-top-color:var(--ps-indigo);animation:ps-tourne .8s linear infinite}' +
    // « Prendre une photo » et « Galerie » : côte à côte, de la même taille, pictogramme bleu au-dessus du mot.
    '.ps-decl .ps-d-boutons{display:grid;grid-template-columns:1fr 1fr;gap:.5rem}' +
    '.ps-decl .ps-d-ajout,.ps-decl .ps-d-prendre{min-height:44px;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.25rem;border:1px solid var(--ps-ligne);background:var(--ps-fond);color:var(--ps-texte);border-radius:12px;padding:.6rem .4rem;font-size:.95rem;line-height:1.2;text-align:center;transition:background-color .15s,border-color .15s}' +
    '.ps-decl .ps-d-ajout svg,.ps-decl .ps-d-prendre svg{color:var(--ps-indigo)}' +
    '.ps-decl .ps-d-ajout:not(:disabled):active,.ps-decl .ps-d-prendre:not(:disabled):active{background:var(--ps-doux);border-color:var(--ps-indigo)}' +
    '.ps-decl .ps-d-ajout:disabled,.ps-decl .ps-d-prendre:disabled{opacity:.5;cursor:default}' +
    '.ps-decl .ps-d-autre{display:block;margin:.5rem auto 0;min-height:44px;border:0;background:none;color:var(--ps-indigo-fonce);font-size:.95rem;font-weight:700;text-decoration:underline;text-underline-offset:3px}' +
    '.ps-decl .ps-d-petit{font-size:.85rem;line-height:1.4;color:var(--ps-gris)}' +
    '.ps-decl .ps-d-fin{text-align:center;text-wrap:balance}' +
    '.ps-decl .ps-d-bas{display:flex;flex-direction:column;gap:.5rem}' +
    '.ps-decl .ps-d-envoyer{border:0;border-radius:12px;background:var(--ps-indigo);color:#fff;font-weight:700;padding:.7rem;min-height:46px;display:flex;align-items:center;justify-content:center;gap:.5rem}' +
    '.ps-decl .ps-d-envoyer.ps-envoi{opacity:.85;cursor:default}' +
    '.ps-decl .ps-d-envoyer.ps-envoi::before{content:"";width:1rem;height:1rem;border-radius:50%;border:2px solid rgba(255,255,255,.45);border-top-color:#fff;animation:ps-tourne .8s linear infinite}' +
    '.ps-decl .ps-erreur{font-size:.95rem;line-height:1.4}' +
    // Carte « Votre remarque ou idée » : croix en haut à droite, « Annuler » et « Envoyer à l'équipe » côte à côte,
    // de la même taille (règle des boutons de Tanguy).
    '.ps-decl .ps-d-fermer{flex:none;width:44px;height:44px;border:0;background:none;padding:0;display:flex;align-items:center;justify-content:center;color:var(--ps-gris);border-radius:10px}' +
    '.ps-decl .ps-d-fermer:disabled{opacity:.4;cursor:default}.ps-decl .ps-d-fermer:active{background:var(--ps-doux)}' +
    '.ps-decl .ps-d-deux{display:grid;grid-template-columns:1fr 1fr;gap:.5rem}' +
    '.ps-decl .ps-d-annuler{border:1px solid var(--ps-ligne);border-radius:12px;background:var(--ps-fond);color:var(--ps-texte);font-weight:700;padding:.7rem .4rem;min-height:46px}' +
    '.ps-decl .ps-d-annuler:disabled{opacity:.5;cursor:default}' +
    '.ps-decl .ps-d-deux .ps-d-envoyer{padding:.7rem .4rem;text-align:center;line-height:1.2}' +
    '.ps-decl .ps-erreur{font-size:.95rem;line-height:1.4}' +
    '.ps-decl .ps-erreur small{display:block;margin-top:.15rem;font-size:.95rem;font-weight:400;color:var(--ps-texte)}' +
    '.ps-decl .ps-erreur:empty{display:none}' +
    // Marges posées ici : celles des champs et boutons de l'appli s'y ajoutaient.
    '.ps-decl .ps-d-tete .ps-d-fermer{margin:0 -.5rem 0 -.4rem;box-shadow:none}.ps-decl label.ps-d-champ,.ps-decl textarea,.ps-decl button.ps-d-envoyer,.ps-decl button.ps-d-annuler{margin:0}.ps-decl button.ps-d-autre{margin:0 auto}' +
    // Rien de brusque : le cadre arrive en fondu, et son contenu aussi quand on change d'étape.
    '@media (prefers-reduced-motion:no-preference){.ps-decl.ps-d-change>*{animation:ps-fondu .22s ease-out}.ps-decl .ps-d-vignette,.ps-decl .ps-erreur{animation:ps-fondu .2s ease-out}}' +
    '@media (prefers-reduced-motion:reduce){.ps-decl .ps-d-vignette.ps-d-prepa::before{animation:none}}';

  function el(tag, cls, texte) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (texte) n.textContent = texte;
    return n;
  }
  function bouton(cls, texte, faire) {
    var b = el('button', cls, texte);
    b.type = 'button';
    b.onclick = faire;
    return b;
  }

  function picto(nom) {
    var s = el('span');
    s.innerHTML = IMG[nom];
    return s.firstChild;
  }
  // « Photos (facultatif, 3 au plus) » : le titre en gras, la précision entre parenthèses en plus léger.
  function titre(n, texte) {
    var m = /^(.*\S)\s*(\([^)]*\))$/.exec(texte);
    if (!m) { n.textContent = texte; return n; }
    n.textContent = m[1] + ' ';
    n.appendChild(el('span', 'ps-d-opt', m[2]));
    return n;
  }
  // Le haut du cadre vient sous le haut du fil, en glissant : on lit la demande depuis son titre, pas depuis la fin.
  function versHaut(f) {
    var fil = f.outils.fil;
    if (!f.carte.parentNode) return;
    var haut = fil.scrollTop + f.carte.getBoundingClientRect().top - fil.getBoundingClientRect().top - 10;
    haut = Math.max(0, Math.min(haut, fil.scrollHeight - fil.clientHeight));
    var doux = !(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches);
    if (doux && fil.scrollTo) { try { fil.scrollTo({ top: haut, behavior: 'smooth' }); return; } catch (e) { /* vieux navigateur */ } }
    fil.scrollTop = haut;
  }
  // Changement d'étape : le nouveau contenu arrive en fondu.
  function fondu(f) {
    f.carte.classList.remove('ps-d-change');
    void f.carte.offsetWidth;
    f.carte.classList.add('ps-d-change');
  }
  // Message d'erreur sous ce qu'il concerne (question, photos, mot), amené à l'écran ; sans repère : au-dessus
  // d'« Envoyer », le bouton restant visible. Une ligne en gras, puis la suite en noir (règle des alertes).
  function dire(f, texte, sous) {
    if (!f.erreur) return;
    var place = sous && sous.parentNode ? sous : null;
    if (place) place.appendChild(f.erreur); else if (f.bas) f.bas.insertBefore(f.erreur, f.bas.firstChild);
    f.erreur.textContent = '';
    if (!texte) return;
    var coupe = /^(.*?[.!?…:])\s+(\S.*)$/.exec(texte);
    f.erreur.appendChild(el('b', '', coupe ? coupe[1].replace(/\s*:$/, '.') : texte));
    if (coupe) f.erreur.appendChild(el('small', '', coupe[2].charAt(0).toUpperCase() + coupe[2].slice(1)));
    var cible = place ? f.erreur : f.bas;
    if (cible && cible.scrollIntoView) {
      var doux = !(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches);
      try { cible.scrollIntoView({ block: place ? 'center' : 'end', behavior: doux ? 'smooth' : 'auto' }); } catch (e) { cible.scrollIntoView(false); }
    }
  }

  // Demande en cours gardée une heure dans l'onglet (sujet, réponses, mots ; pas les photos) : sur Android, ouvrir
  // l'appareil photo peut faire recharger la page au retour, on retrouve alors sa demande là où on l'avait laissée.
  var CLE_BROUILLON = 'papote-support-demande';
  function garder(f) {
    try {
      if (f.jete) return;
      if (f.fini || !f.motif) { sessionStorage.removeItem(CLE_BROUILLON); return; }
      sessionStorage.setItem(CLE_BROUILLON, JSON.stringify({ t: Date.now(), cle: f.cle, famille: f.famille, propose: f.propose, motif: f.motif, reponses: f.reponses, texte: f.texte || '', message: f.message || '', photos: f.photos.length + f.enPrepa }));
    } catch (e) { /* navigation privée : rien n'est gardé */ }
  }
  function brouillon() {
    try {
      var d = JSON.parse(sessionStorage.getItem(CLE_BROUILLON) || 'null');
      if (!d || !(Date.now() - d.t < 3600e3) || !MOTIFS.some(function (m) { return m.id === d.motif; })) return null;
      return d;
    } catch (e) { return null; }
  }

  function nouvelleCle() {
    var a = new Uint8Array(12);
    (window.crypto || window.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  }

  // Photo du téléphone → JPEG de 1600 px au plus, dans le bon sens (EXIF), en base64 + adresse pour la vignette.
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
  function reduire(fichier) {
    return ouvrirImage(fichier).then(function (image) {
      var l = image.width, h = image.height;
      if (!l || !h) throw new Error('illisible');
      var k = Math.min(1, COTE_MAX / Math.max(l, h));
      var c = document.createElement('canvas');
      c.width = Math.round(l * k);
      c.height = Math.round(h * k);
      var ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(image, 0, 0, c.width, c.height);
      if (image.close) image.close();
      return new Promise(function (ok, ko) {
        c.toBlob(function (blob) {
          if (!blob) return ko(new Error('illisible'));
          var r = new FileReader();
          r.onload = function () { ok({ base64: String(r.result).split(',')[1], url: URL.createObjectURL(blob), octets: blob.size }); };
          r.onerror = function () { ko(r.error); };
          r.readAsDataURL(blob);
        }, 'image/jpeg', 0.82);
      });
    });
  }

  // « Réessayer » porte la même clé : jamais deux fois la même demande. Mais complétée depuis un envoi resté sans réponse,
  // elle en prend une autre : le serveur, qui a peut-être déjà la première, jetterait ce qui a été ajouté.
  function cleDuContenu(f, contenu) {
    var c = JSON.stringify(contenu);
    if (f.parti && f.parti !== c) f.cle = nouvelleCle();
    f.parti = c;
    return f.cle;
  }
  // Ce qui vient de partir, dans la conversation (chat-support.js d'avant, encore en mémoire du navigateur : sans noter).
  function noter(o, dit, merci) {
    if (o.noter) { o.noter(dit, merci); return; }
    o.historique().push({ role: 'user', content: dit }, { role: 'assistant', content: merci });
    o.sauver();
  }
  function famille() { try { return (window.papoteFamille && window.papoteFamille()) || null; } catch (e) { return null; } }
  function ailleurs(f) { var ici = famille(); return !!(ici && f.famille && f.famille !== ici); } // autre famille ouverte depuis
  // Rien de rempli, et l'assistant propose maintenant un autre sujet : la demande s'ouvre sur ce sujet-là.
  function depassee(f, motif) {
    var rempli = Object.keys(f.reponses || {}).some(function (k) { return (f.reponses[k] || []).length; }) || (f.texte || '').trim() || (f.message || '').trim()
      || (Array.isArray(f.photos) ? f.photos.length + f.enPrepa : f.photos);
    return !f.envoi && !rempli && motif !== f.propose && MOTIFS.some(function (m) { return m.id === motif; });
  }
  function retirer() {
    if (!formulaire) return;
    formulaire.jete = true;
    if (formulaire.carte.parentNode) formulaire.carte.parentNode.removeChild(formulaire.carte);
    formulaire = null;
    try { sessionStorage.removeItem(CLE_BROUILLON); } catch (e) { /* rien */ }
  }
  var formulaire = null; // carte en cours : gardée si la bulle se ferme puis se rouvre
  var styleMis = false;

  // outils : { fil, historique() , ajouter(role, texte), sauver() } fournis par chat-support.js.
  // motif : sujet reconnu par l'assistant (« [MOTIF:chargeur] ») : la demande s'ouvre directement dessus, avec « Changer ».
  function proposer(outils, motif, force) {
    if (!styleMis) {
      var s = el('style');
      s.textContent = css;
      document.head.appendChild(s);
      styleMis = true;
    }
    // Un autre sujet demandé tout droit (« Un gros problème ? » de la page Aide, 21/12) : la demande commencée sur un
    // autre sujet laisse la place.
    if (force && formulaire && !formulaire.fini && !formulaire.envoi && motif && formulaire.motif !== motif) retirer();
    if (formulaire && !formulaire.fini && (ailleurs(formulaire) || depassee(formulaire, motif))) retirer();
    if (formulaire && !formulaire.fini) {
      outils.fil.appendChild(formulaire.carte);
      formulaire.outils = outils;
      outils.fil.scrollTop = outils.fil.scrollHeight;
      return;
    }
    formulaire = creer(outils, motif, force);
    outils.fil.appendChild(formulaire.carte);
    outils.fil.scrollTop = outils.fil.scrollHeight;
    // Sujet déjà choisi : on lit la demande depuis son titre, avec « Changer » à côté.
    if (formulaire.motif) versHaut(formulaire);
  }

  function creer(outils, motif, force) {
    var f = { outils: outils, carte: el('div', 'ps-decl'), cle: nouvelleCle(), famille: famille(), propose: motif || null, motif: null, reponses: {}, photos: [], enPrepa: 0, envoi: false, fini: false };
    f.carte.setAttribute('role', 'group');
    f.carte.setAttribute('aria-label', 'Demande à l’équipe Papote');
    // Clavier ouvert dans un champ du cadre : toucher un bouton ne retire pas la main au champ pendant l'appui
    // (sinon la fenêtre se redessine sous le doigt et le toucher est perdu : « il faut toucher deux fois »). Le
    // bouton agit au premier toucher, puis le clavier se range.
    f.carte.addEventListener('mousedown', function (e) {
      if (e.target.closest && e.target.closest('button') && /^(TEXTAREA|INPUT)$/.test((document.activeElement || {}).tagName || '')) e.preventDefault();
    });
    f.carte.addEventListener('click', function (e) {
      var a = document.activeElement;
      if (e.target.closest && e.target.closest('button') && a && f.carte.contains(a) && /^(TEXTAREA|INPUT)$/.test(a.tagName)) setTimeout(function () { a.blur(); }, 0);
    });
    var d = brouillon();
    // Sujet demandé tout droit (page Aide, 21/12) différent du brouillon gardé : le nouveau sujet l'emporte.
    if (force && d && motif && d.motif !== motif && MOTIFS.some(function (m) { return m.id === motif; })) d = null;
    if (d && (ailleurs(d) || depassee(d, motif))) d = null;
    if (d) {
      f.propose = d.propose || null;
      f.motif = d.motif; f.reponses = d.reponses || {}; f.texte = d.texte; f.message = d.message; f.photosPerdues = d.photos > 0;
      if (typeof d.cle === 'string') f.cle = d.cle;
      details(f);
    } else if (motif && MOTIFS.some(function (m) { return m.id === motif; })) {
      f.motif = motif;
      garder(f);
      details(f);
    } else {
      choisirMotif(f);
    }
    return f;
  }

  // Croix de la demande : la conversation revient, avec « Contacter l'équipe » ; ce qui est rempli est gardé.
  function croixDe(f) {
    var x = f.croix = bouton('ps-d-fermer', '', function () {
      if (f.envoi) return;
      if (!(f.outils.fermer && f.outils.fermer()) && f.carte.parentNode) f.carte.parentNode.removeChild(f.carte);
    });
    x.innerHTML = IMG.croix.replace(/width="14" height="14"/, 'width="18" height="18"');
    x.setAttribute('aria-label', 'Fermer la demande');
    return x;
  }
  function choisirMotif(f) {
    var deja = f.carte.childNodes.length > 0;
    f.carte.textContent = '';
    f.erreur = f.bas = null;
    var tete = el('div', 'ps-d-tete');
    tete.appendChild(el('div')).appendChild(el('h3', '', 'Que se passe-t-il ?'));
    tete.appendChild(croixDe(f));
    f.carte.appendChild(tete);
    var liste = el('div', 'ps-d-motifs');
    CATEGORIES.forEach(function (c) {
      liste.appendChild(bouton('', c.libelle, function () { choisirDetail(f, c); }));
    });
    f.carte.appendChild(liste);
    f.carte.appendChild(bouton('ps-d-autre', 'Autre demande', function () { prendre(f, 'autre'); }));
    if (deja) { fondu(f); versHaut(f); }
  }
  function prendre(f, id) {
    if (f.motif !== id) { f.motif = id; f.reponses = {}; }
    garder(f);
    details(f);
  }
  // Étape 2 : le détail de la catégorie, avec « Retour » vers les catégories.
  function choisirDetail(f, c) {
    f.carte.textContent = '';
    f.erreur = f.bas = null;
    var tete = el('div', 'ps-d-tete');
    var nom = el('div');
    nom.appendChild(el('span', 'ps-d-sur', 'Que se passe-t-il ?'));
    nom.appendChild(el('h3', '', c.libelle));
    tete.appendChild(nom);
    var retour = bouton('ps-d-changer', '', function () { choisirMotif(f); });
    retour.appendChild(el('span', '', 'Retour'));
    retour.setAttribute('aria-label', 'Revenir aux catégories');
    tete.appendChild(retour);
    tete.appendChild(croixDe(f));
    f.carte.appendChild(tete);
    var liste = el('div', 'ps-d-motifs');
    c.motifs.forEach(function (id) {
      var m = MOTIFS.filter(function (x) { return x.id === id; })[0];
      liste.appendChild(bouton('', m.libelle, function () { prendre(f, id); }));
    });
    f.carte.appendChild(liste);
    fondu(f); versHaut(f);
  }

  function motifDe(f) {
    for (var i = 0; i < MOTIFS.length; i++) if (MOTIFS[i].id === f.motif) return MOTIFS[i];
    return null;
  }

  // Réponse qui demande une photo précise (photoSi), sinon null.
  function photoDemandee(f) {
    var m = motifDe(f);
    for (var i = 0; m && i < m.q.length; i++) {
      var p = m.q[i].photoSi && m.q[i].photoSi[(f.reponses[i] || [])[0]];
      if (p) return p;
    }
    return null;
  }
  function titrePhotos(f, m) {
    var p = photoDemandee(f);
    return p ? p.titre : m.photo === 'oui' ? 'Photos (au moins une, 3 au plus)' : 'Photos (facultatif, 3 au plus)';
  }
  function majPhotoSi(f) {
    if (!f.titrePhotos) return;
    f.titrePhotos.textContent = '';
    titre(f.titrePhotos, titrePhotos(f, motifDe(f)));
  }

  function details(f) {
    var m = motifDe(f);
    var carte = f.carte;
    carte.textContent = '';
    var tete = el('div', 'ps-d-tete');
    var nom = el('div');
    nom.appendChild(el('span', 'ps-d-sur', 'Votre demande'));
    nom.appendChild(el('h3', '', m.libelle));
    tete.appendChild(nom);
    var changer = bouton('ps-d-changer', '', function () { if (f.envoi) return; var c = categorieDe(f.motif); if (c) choisirDetail(f, c); else choisirMotif(f); });
    changer.appendChild(el('span', '', 'Changer'));
    changer.setAttribute('aria-label', 'Changer de sujet');
    f.boutonChanger = changer;
    tete.appendChild(changer);
    tete.appendChild(croixDe(f));
    carte.appendChild(tete);
    f.groupes = [];

    m.q.forEach(function (q, iq) {
      var groupe = el('fieldset');
      groupe.appendChild(el('legend', '', q.titre.replace(/ \?$/, '\u00a0?')));
      // Réponses courtes : côte à côte, de la même taille ; la demande tient presque sur un écran.
      var plusLong = Math.max.apply(null, q.choix.map(function (c) { return c.length; }));
      var choix = el('div', 'ps-d-choix' + (q.choix.length === 3 && plusLong <= 14 ? ' ps-d-trois' : q.choix.length === 4 && plusLong <= 14 ? ' ps-d-paires' : ''));
      var conseil = el('p', 'ps-d-conseil');
      conseil.hidden = true;
      var montrer = function () {
        var pris = f.reponses[iq] || [];
        Array.prototype.forEach.call(choix.children, function (b) { b.setAttribute('aria-pressed', String(pris.indexOf(b.textContent) !== -1)); });
        var texteConseil = q.conseil && pris.map(function (p) { return q.conseil[p]; }).filter(Boolean)[0];
        conseil.textContent = texteConseil || '';
        conseil.hidden = !texteConseil;
        if (q.photoSi) majPhotoSi(f);
      };
      q.choix.forEach(function (c) {
        var bc = choix.appendChild(bouton('', c, function () {
          if (f.envoi) return;
          var pris = f.reponses[iq] || [];
          if (q.multi) {
            var i = pris.indexOf(c);
            if (i !== -1) f.reponses[iq] = pris.filter(function (x) { return x !== c; });
            else f.reponses[iq] = c === q.seul ? [c] : pris.filter(function (x) { return x !== q.seul; }).concat([c]);
          } else {
            f.reponses[iq] = [c];
          }
          montrer();
          dire(f, '');
          garder(f);
        }));
        bc.appendChild(picto('coche'));
      });
      f.groupes[iq] = groupe;
      groupe.appendChild(choix);
      groupe.appendChild(conseil);
      carte.appendChild(groupe);
      montrer();
    });

    if (m.t) {
      var lt = el('label', 'ps-d-champ');
      lt.appendChild(titre(el('span'), m.t));
      f.champTexte = el('input');
      f.champTexte.type = 'text';
      f.champTexte.maxLength = 200;
      f.champTexte.value = f.texte || '';
      f.champTexte.oninput = function () { f.texte = f.champTexte.value; garder(f); };
      lt.appendChild(f.champTexte);
      carte.appendChild(lt);
    } else {
      f.champTexte = null;
    }

    if (m.photo !== 'non') {
      var gp = el('fieldset');
      f.titrePhotos = gp.appendChild(titre(el('legend'), titrePhotos(f, m)));
      if (m.aide) gp.appendChild(el('p', 'ps-d-petit', m.aide));
      if (f.photosPerdues && !f.photos.length) f.rappelPhotos = gp.appendChild(el('p', 'ps-d-petit', 'Vos photos n’ont pas été gardées : ajoutez-les de nouveau.'));
      f.zonePhotos = el('div', 'ps-d-photos');
      gp.appendChild(f.zonePhotos);
      carte.appendChild(gp);
      f.groupePhotos = gp;
      dessinerPhotos(f);
    } else {
      f.titrePhotos = f.zonePhotos = f.groupePhotos = null;
    }

    var lm = el('label', 'ps-d-champ');
    lm.appendChild(titre(el('span'), m.messageObligatoire ? 'Dites-nous en quelques mots' : 'Un mot de plus ? (facultatif)'));
    f.groupeMessage = lm;
    f.champMessage = el('textarea');
    f.champMessage.rows = 2;
    f.champMessage.maxLength = 1500;
    f.champMessage.value = f.message || '';
    f.champMessage.oninput = function () { f.message = f.champMessage.value; dire(f, ''); garder(f); };
    lm.appendChild(f.champMessage);
    carte.appendChild(lm);

    f.bas = el('div', 'ps-d-bas');
    f.erreur = el('div', 'ps-erreur');
    f.erreur.setAttribute('role', 'alert');
    f.bas.appendChild(f.erreur);
    f.boutonEnvoyer = bouton('ps-d-envoyer', 'Envoyer la demande', function () { envoyer(f); });
    f.bas.appendChild(f.boutonEnvoyer);
    f.attente = f.bas.appendChild(el('p', 'ps-d-petit ps-d-fin', DELAI));
    f.attente.setAttribute('aria-live', 'polite');
    carte.appendChild(f.bas);
    fondu(f);
    versHaut(f);
  }

  function dessinerPhotos(f) {
    var z = f.zonePhotos;
    if (!z) return;
    z.textContent = '';
    var rangee = el('div', 'ps-d-vignettes');
    f.photos.forEach(function (p, i) {
      var v = el('div', 'ps-d-vignette');
      var img = el('img');
      img.src = p.url;
      img.alt = 'Photo ' + (i + 1);
      v.appendChild(img);
      var x = bouton('', '', function () {
        if (f.envoi) return;
        URL.revokeObjectURL(p.url);
        f.photos.splice(f.photos.indexOf(p), 1);
        garder(f);
        dessinerPhotos(f);
      });
      x.appendChild(el('span')).appendChild(picto('croix'));
      x.setAttribute('aria-label', 'Retirer la photo ' + (i + 1));
      x.hidden = f.envoi;
      v.appendChild(x);
      rangee.appendChild(v);
    });
    for (var k = 0; k < f.enPrepa; k++) {
      var prepa = el('div', 'ps-d-vignette ps-d-prepa');
      prepa.setAttribute('role', 'img');
      prepa.setAttribute('aria-label', 'Photo en préparation');
      rangee.appendChild(prepa);
    }
    z.appendChild(rangee);
    var place = MAX_PHOTOS - f.photos.length - f.enPrepa;
    if (place > 0) {
      // Deux boutons, comme dans l'appli (Tanguy, 27/11) : sur Android, un seul champ n'ouvrait que la galerie.
      // Côte à côte, de la même taille, sans emoji (Tanguy, 10/12).
      var boutons = el('div', 'ps-d-boutons');
      var prendre = bouton('ps-d-prendre', '', function () { prendrePhotos(f, true); });
      prendre.appendChild(picto('appareil'));
      prendre.appendChild(el('span', '', 'Prendre une photo'));
      var ajout = bouton('ps-d-ajout', '', function () { prendrePhotos(f, false); });
      ajout.appendChild(picto('galerie'));
      ajout.appendChild(el('span', '', 'Galerie'));
      prendre.disabled = ajout.disabled = f.envoi;
      boutons.appendChild(prendre);
      boutons.appendChild(ajout);
      z.appendChild(boutons);
    } else {
      z.appendChild(el('p', 'ps-d-petit', MAX_PHOTOS + ' photos, c’est le maximum. Retirez-en une pour la changer.'));
    }
  }

  // « capture » ouvre l'appareil photo (une photo à la fois) ; sans, la galerie (plusieurs d'un coup).
  function prendrePhotos(f, appareil) {
    if (f.envoi) return;
    var champ = el('input');
    champ.type = 'file';
    champ.accept = 'image/*';
    if (appareil) champ.setAttribute('capture', 'environment');
    else champ.multiple = true;
    champ.style.display = 'none';
    champ.onchange = function () {
      var fichiers = Array.prototype.slice.call(champ.files || [], 0, MAX_PHOTOS - f.photos.length - f.enPrepa);
      champ.remove();
      if (!fichiers.length) return;
      dire(f, '');
      f.photosPerdues = false;
      if (f.rappelPhotos) { f.rappelPhotos.remove(); f.rappelPhotos = null; }
      f.enPrepa += fichiers.length;
      dessinerPhotos(f);
      fichiers.forEach(function (fichier) {
        // Les photos gardent l'ordre du choix, même si une petite est prête avant une grande.
        var rang = f.rang = (f.rang || 0) + 1;
        reduire(fichier).then(function (p) {
          p.rang = rang;
          f.photos.push(p);
          f.photos.sort(function (x, y) { return x.rang - y.rang; });
        }, function () {
          dire(f, 'Une photo ne s’ouvre pas. Choisissez-en une autre.', f.groupePhotos);
        }).then(function () {
          f.enPrepa--;
          garder(f);
          dessinerPhotos(f);
        });
      });
    };
    document.body.appendChild(champ);
    champ.click();
  }

  // Ce qui manque avant l'envoi : { texte, sous } (le message se pose sous ce qu'il concerne), ou null.
  function manque(f) {
    var m = motifDe(f);
    for (var i = 0; i < m.q.length; i++) {
      if (!(f.reponses[i] || []).length) return { texte: 'Touchez une réponse.', sous: f.groupes[i] };
    }
    if (m.messageObligatoire && !(f.message || '').trim()) return { texte: 'Dites-nous en quelques mots ce qui se passe.', sous: f.groupeMessage };
    if (f.enPrepa) return { texte: 'Une photo est en préparation, un instant…', sous: f.groupePhotos };
    var demandee = photoDemandee(f);
    if (demandee && !f.photos.length) return { texte: demandee.rappel, sous: f.groupePhotos };
    if (m.photo === 'oui' && !f.photos.length) return { texte: 'Ajoutez au moins une photo, elle nous aide à vous répondre vite.', sous: f.groupePhotos };
    return null;
  }

  function envoyer(f) {
    if (f.envoi || f.fini) return; // double appui : un seul envoi
    var probleme = manque(f);
    if (probleme) { dire(f, probleme.texte, probleme.sous); return; }
    var m = motifDe(f);
    f.envoi = true;
    dire(f, '');
    if (f.boutonChanger) f.boutonChanger.disabled = f.croix.disabled = true;
    f.boutonEnvoyer.classList.add('ps-envoi');
    f.boutonEnvoyer.setAttribute('aria-disabled', 'true');
    f.boutonEnvoyer.textContent = 'Envoi…';
    dessinerPhotos(f);
    var reponses = m.q.map(function (q, i) { return { question: q.titre, reponse: (f.reponses[i] || []).join(', ') }; });
    if (m.t && (f.texte || '').trim()) reponses.push({ question: m.t.replace(/ \(facultatif\)$/, ''), reponse: f.texte.trim() });
    var corps = {
      famille: f.famille || famille(),
      cle: cleDuContenu(f, [m.id, reponses, (f.message || '').trim(), f.photos.map(function (p) { return p.url; })]),
      motif: m.id,
      reponses: reponses,
      message: (f.message || '').trim(),
      photos: f.photos.map(function (p) { return p.base64; }),
      conversation: f.outils.historique().slice(-12),
    };
    var minuterie = null;
    // Connexion faible : passé 8 s, une ligne dit que c'est normal (les photos pèsent), sans rien bloquer.
    var patience = setTimeout(function () {
      if (f.envoi && f.attente) f.attente.textContent = corps.photos.length ? 'L’envoi des photos peut prendre une minute si la connexion est faible. Gardez cette page ouverte.' : 'La connexion est lente, l’envoi continue. Gardez cette page ouverte.';
    }, 8000);
    var finAttente = function () { clearTimeout(patience); if (f.attente) f.attente.textContent = DELAI; };
    var controle = window.AbortController ? new AbortController() : null;
    Promise.resolve(window.papoteJeton ? window.papoteJeton() : null)
      .then(function (jeton) {
        if (!jeton) return Promise.reject({ erreur: 'Reconnectez-vous à l’appli, puis recommencez.' });
        // 45 s sans photo ; 2 minutes avec (3 photos sur une 4G faible de campagne n'arrivaient jamais en 45 s).
        if (controle) minuterie = setTimeout(function () { controle.abort(); }, corps.photos.length ? 120000 : 45000);
        return fetch(API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + jeton },
          body: JSON.stringify(corps),
          signal: controle ? controle.signal : undefined,
        });
      })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) { return r.ok && d.ok ? d : Promise.reject(d); });
      })
      .then(function () {
        clearTimeout(minuterie);
        finAttente();
        reussi(f, m);
      }, function (d) {
        clearTimeout(minuterie);
        finAttente();
        f.envoi = false;
        f.boutonEnvoyer.classList.remove('ps-envoi');
        f.boutonEnvoyer.removeAttribute('aria-disabled');
        f.boutonEnvoyer.textContent = 'Réessayer';
        if (f.boutonChanger) f.boutonChanger.disabled = f.croix.disabled = false;
        dire(f, (d && d.erreur) || ('Envoi impossible. Vérifiez la connexion internet, puis touchez « Réessayer ». Rien n’est perdu.'));
        dessinerPhotos(f);
      });
  }

  function reussi(f, m) {
    f.fini = true;
    garder(f);
    if (f.jete || ailleurs(f)) return; // déconnexion ou autre famille entre-temps : partie, mais rien ne s'écrit ici
    setTimeout(function () { f.photos.forEach(function (p) { URL.revokeObjectURL(p.url); }); }, 1000);
    var o = f.outils;
    var merci = 'C’est envoyé ! Nous vous répondons sous 48 h, par téléphone ou par e-mail.';
    // Repère lu par le serveur (support.js, etatMain) : « (Déclaration … envoyée) », sans parenthèse à l'intérieur.
    noter(o, '(Déclaration « ' + m.libelle.replace(/\s*\([^)]*\)/g, '') + ' » envoyée)', merci);
    o.confirmer(f.carte, merci);
  }

  // ---------- « Votre remarque ou idée » (Tanguy, 15-16/12) ----------
  // Un toucher (ligne fixe du chat, bouton proposé par l'assistant, ou « Donner mon avis » de l'e-mail d'un mois),
  // un champ, « Envoyer à l'équipe », un merci. Même envoi que les déclarations (motif « remarque ») : la remarque
  // arrive dans l'admin (Clients > Remarques) et par e-mail à l'équipe. Pas de photo, pas d'accusé par e-mail.
  // Le texte en cours est gardé une heure dans l'onglet (bulle fermée puis rouverte, page rechargée) ; « Annuler »
  // et la croix le jettent. Coupure réseau : le texte reste, « Réessayer » renvoie avec la même clé (jamais en double).
  var CLE_REMARQUE = 'papote-support-remarque';
  var remarqueF = null;

  function garderRemarque(r) {
    try {
      if (r.fini || r.jete) { sessionStorage.removeItem(CLE_REMARQUE); return; }
      sessionStorage.setItem(CLE_REMARQUE, JSON.stringify({ t: Date.now(), cle: r.cle, famille: r.famille, texte: r.champ.value, origine: r.origine }));
    } catch (e) { /* navigation privée : rien n'est gardé */ }
  }
  function brouillonRemarque() {
    try {
      var d = JSON.parse(sessionStorage.getItem(CLE_REMARQUE) || 'null');
      return d && Date.now() - d.t < 3600e3 && typeof d.texte === 'string' && !ailleurs(d) ? d : null;
    } catch (e) { return null; }
  }

  // outils : { fil, historique(), ajouter(role, texte), sauver() } fournis par chat-support.js.
  // o : { texte (déjà rempli), origine ('chat' | 'assistant' | 'un-mois'), reprise (réafficher seulement si ouverte) }.
  function remarque(outils, o) {
    o = o || {};
    if (!styleMis) {
      var s = el('style');
      s.textContent = css;
      document.head.appendChild(s);
      styleMis = true;
    }
    // Commencée dans une autre famille (« chez Mamie, … ») : elle ne part pas au nom de celle-ci.
    if (remarqueF && !remarqueF.fini && ailleurs(remarqueF)) { remarqueF.jete = true; garderRemarque(remarqueF); remarqueF.carte.remove(); remarqueF = null; }
    var r = remarqueF && !remarqueF.fini && !remarqueF.jete ? remarqueF : null;
    if (!r && o.reprise) {
      var b = brouillonRemarque();
      if (!b) return false;
      o = { texte: b.texte, origine: b.origine, cle: b.cle };
    }
    if (r) {
      r.outils = outils;
      if (!o.reprise) {
        if (o.texte && !r.champ.value.trim()) { r.champ.value = o.texte; r.champ.rows = Math.min(9, Math.max(4, o.texte.split('\n').length + 2)); garderRemarque(r); }
        if (o.origine) r.origine = o.origine;
      }
    } else {
      r = remarqueF = creerRemarque(outils, o);
    }
    outils.fil.appendChild(r.carte);
    if (!o.reprise) {
      versHaut(r);
      // La personne vient de toucher « Écrire » : le champ prend la main (le clavier s'ouvre, comme « Être rappelé »).
      setTimeout(function () { try { r.champ.focus({ preventScroll: true }); } catch (e) { r.champ.focus(); } }, 250);
    } else outils.fil.scrollTop = outils.fil.scrollHeight;
    return true;
  }
  function remarqueOuverte() { return !!(remarqueF && !remarqueF.fini && !remarqueF.jete) || !!brouillonRemarque(); }

  function creerRemarque(outils, o) {
    var r = { outils: outils, carte: el('div', 'ps-decl ps-remarque-carte'), cle: o.cle || nouvelleCle(), famille: famille(), origine: o.origine || 'chat', envoi: false, fini: false };
    var carte = r.carte;
    carte.setAttribute('role', 'group');
    carte.setAttribute('aria-label', 'Votre remarque ou idée pour l’équipe Papote');
    // Clavier ouvert : un bouton du cadre agit au premier toucher (même garde que la demande guidée).
    carte.addEventListener('mousedown', function (e) {
      if (e.target.closest && e.target.closest('button') && /^(TEXTAREA|INPUT)$/.test((document.activeElement || {}).tagName || '')) e.preventDefault();
    });
    var tete = el('div', 'ps-d-tete');
    var nom = el('div');
    nom.appendChild(el('span', 'ps-d-sur', 'Pour l’équipe Papote'));
    nom.appendChild(el('h3', '', 'Votre remarque ou idée'));
    tete.appendChild(nom);
    var croix = bouton('ps-d-fermer', '', function () { jeter(r); });
    croix.innerHTML = IMG.croix.replace(/width="14" height="14"/, 'width="18" height="18"');
    croix.setAttribute('aria-label', 'Fermer sans envoyer');
    tete.appendChild(croix);
    r.croix = croix;
    carte.appendChild(tete);
    carte.appendChild(el('p', '', 'Ce qui vous plaît, ce qui vous gêne, ce qui manque : tout nous aide. Chaque message est lu par l’équipe.'));
    var champ = el('label', 'ps-d-champ');
    champ.appendChild(el('span', '', 'Votre message'));
    r.champ = el('textarea');
    r.champ.rows = 4;
    r.champ.maxLength = 1500;
    r.champ.placeholder = 'Écrivez ici';
    r.champ.value = o.texte || '';
    // Petit mot prérempli (« Bonjour, … Cordialement, prénom », Tanguy 23/12) : le champ s'agrandit pour tout montrer.
    r.champ.rows = Math.min(9, Math.max(4, r.champ.value.split('\n').length + 2));
    r.champ.oninput = function () { if (r.erreur.textContent) dire(r, ''); garderRemarque(r); };
    champ.appendChild(r.champ);
    carte.appendChild(champ);
    r.bas = el('div', 'ps-d-bas');
    r.erreur = el('div', 'ps-erreur');
    r.erreur.setAttribute('role', 'alert');
    r.bas.appendChild(r.erreur);
    var deux = el('div', 'ps-d-deux');
    r.annuler = bouton('ps-d-annuler', 'Annuler', function () { jeter(r); });
    r.boutonEnvoyer = bouton('ps-d-envoyer', 'Envoyer', function () { envoyerRemarque(r); });
    deux.appendChild(r.annuler);
    deux.appendChild(r.boutonEnvoyer);
    r.bas.appendChild(deux);
    carte.appendChild(r.bas);
    garderRemarque(r);
    return r;
  }

  function jeter(r) {
    if (r.envoi) return;
    r.jete = true;
    garderRemarque(r);
    var carte = r.carte;
    var fin = function () { if (carte.parentNode) carte.parentNode.removeChild(carte); };
    // Rien de brusque : la carte s'efface en fondu.
    if (carte.animate && window.matchMedia && matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      carte.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-out' }).onfinish = fin;
    } else fin();
  }

  function envoyerRemarque(r) {
    if (r.envoi) return;
    var texte = r.champ.value.trim();
    if (!texte) { dire(r, 'Écrivez quelques mots avant d’envoyer.', r.champ.parentNode); r.champ.focus(); return; }
    r.envoi = true;
    dire(r, '');
    r.boutonEnvoyer.classList.add('ps-envoi');
    r.boutonEnvoyer.setAttribute('aria-disabled', 'true');
    r.boutonEnvoyer.textContent = 'Envoi…';
    r.annuler.disabled = true;
    var corps = {
      famille: r.famille || famille(),
      cle: cleDuContenu(r, texte),
      motif: 'remarque',
      message: texte,
      origine: r.origine,
      // La conversation ne part que si l'assistant a proposé l'envoi : elle explique la remarque.
      conversation: r.origine === 'assistant' ? r.outils.historique().slice(-12) : [],
    };
    var minuterie = null;
    var controle = window.AbortController ? new AbortController() : null;
    Promise.resolve(window.papoteJeton ? window.papoteJeton() : null)
      .then(function (jeton) {
        if (!jeton) return Promise.reject({ erreur: 'Reconnectez-vous à l’appli, puis recommencez. Votre texte est gardé.' });
        if (controle) minuterie = setTimeout(function () { controle.abort(); }, 45000);
        return fetch(API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + jeton },
          body: JSON.stringify(corps),
          signal: controle ? controle.signal : undefined,
        });
      })
      .then(function (rep) {
        return rep.json().catch(function () { return {}; }).then(function (d) { return rep.ok && d.ok ? d : Promise.reject(d); });
      })
      .then(function () {
        clearTimeout(minuterie);
        remarqueEnvoyee(r, texte);
      }, function (d) {
        clearTimeout(minuterie);
        r.envoi = false;
        r.boutonEnvoyer.classList.remove('ps-envoi');
        r.boutonEnvoyer.removeAttribute('aria-disabled');
        r.boutonEnvoyer.textContent = 'Réessayer';
        r.annuler.disabled = false;
        dire(r, (d && d.erreur) || 'Envoi impossible pour l’instant. Vérifiez la connexion internet, puis touchez « Réessayer ». Votre texte est gardé.');
      });
  }

  function remarqueEnvoyee(r, texte) {
    r.fini = true;
    if (r.jete) return; // déconnexion entre-temps
    garderRemarque(r);
    if (ailleurs(r)) return; // autre famille entre-temps : partie, mais rien ne s'écrit dans sa conversation
    var o = r.outils;
    var merci = 'Merci ! Votre message est bien arrivé chez l’équipe Papote. Si besoin, nous vous répondrons par e-mail.';
    noter(o, texte.slice(0, 1000), merci);
    o.confirmer(r.carte, merci, texte.slice(0, 1000));
  }

  // Déconnexion (papoteChat.oublier) : la demande (réponses, mots, photos) et la remarque en cours quittent ce téléphone.
  function oublier() {
    retirer();
    try { sessionStorage.removeItem(CLE_BROUILLON); } catch (e) { /* rien */ }
    if (remarqueF) { remarqueF.jete = true; if (remarqueF.carte.parentNode) remarqueF.carte.parentNode.removeChild(remarqueF.carte); }
    remarqueF = null;
    try { sessionStorage.removeItem(CLE_REMARQUE); } catch (e) { /* rien */ }
  }

  window.PapoteDeclaration = { proposer: proposer, remarque: remarque, remarqueOuverte: remarqueOuverte, oublierRemarque: oublier, _motifs: MOTIFS, _categories: CATEGORIES };
})();
