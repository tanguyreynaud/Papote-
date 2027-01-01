// Fenêtres de l'app à la place des confirm() et alert() du navigateur, jugées vieillottes.

// Fenêtres ouvertes, la plus récente en dernier : le bouton retour d'Android ferme la dernière.
const ouvertes = [];

// ---------- Lecteur d'écran et clavier (relecture du 25/12) ----------
// Une fenêtre ou une feuille du bas ouverte prend la main : elle est annoncée par son titre, la page derrière ne se lit
// et ne se touche plus, Tab reste dedans, Échap la ferme. Fermée, la main revient au bouton qui l'a ouverte.
let numeroFenetre = 0;
let suivreFenetres = () => {}; // posé par tenirLaMain : l'admin a ses propres règles (dialogue.js)
const fenetreDuDessus = () => [...document.querySelectorAll('.dialog-back:not(.closing)')].pop() || null;
const feuilleOuverte = () => document.querySelector('.sheet:not([hidden])');

// Le bouton qui vient d'être touché. Un iPhone ne donne pas la main au bouton touché : on prend alors le dernier toucher.
function boutonDOrigine() {
  const a = document.activeElement;
  if (a && a !== document.body) return a;
  if (!dernierToucher || performance.now() - dernierToucher.t > 1000) return null;
  return dernierToucher.ev.target?.closest?.('button, a, [tabindex]') || null;
}

// Jamais un champ de texte : le clavier du téléphone s'ouvrirait tout seul.
function rendreLaMain(origine, fenetre) {
  const a = document.activeElement;
  if (a && a !== document.body && !fenetre.contains(a)) return; // la main est déjà ailleurs, voulue par l'écran
  if (!origine?.isConnected || origine.matches('input, textarea, select') || !origine.getClientRects().length) return;
  origine.focus({ preventScroll: true });
}

/**
 * Appli des proches : tient la main dans la fenêtre ou la feuille ouverte. auDessus() : appel ou petit guide à l'écran
 * (Échap n'y fait rien) ; ouverture() : quelque chose vient de s'ouvrir ; retour() : ferme la feuille, comme sa croix.
 */
export function tenirLaMain({ auDessus, ouverture, retour }) {
  const page = document.querySelectorAll('body > main, body > nav');
  const inerte = () => { const oui = !!(fenetreDuDessus() || feuilleOuverte()); page.forEach((e) => { e.inert = oui; }); };
  suivreFenetres = (ouvre) => { inerte(); if (ouvre) ouverture(); };
  const origines = new Map();
  for (const feuille of document.querySelectorAll('.sheet')) {
    const titre = feuille.querySelector('.sheet-head h2');
    titre.id ||= `${feuille.id}-titre`;
    titre.tabIndex = -1;
    feuille.setAttribute('role', 'dialog');
    feuille.setAttribute('aria-modal', 'true');
    feuille.setAttribute('aria-labelledby', titre.id);
    let ouverte = !feuille.hidden;
    new MutationObserver(() => {
      if (ouverte === !feuille.hidden) return;
      ouverte = !feuille.hidden;
      if (ouverte) {
        const origine = boutonDOrigine();
        origines.set(feuille, feuille.contains(origine) ? null : origine);
        suivreFenetres(true);
        // « Nouveau rappel » donne déjà la main à son premier champ ; une question posée par-dessus la garde aussi.
        if (!feuille.contains(document.activeElement) && !fenetreDuDessus()) titre.focus({ preventScroll: true });
      } else {
        suivreFenetres(false);
        if (!fenetreDuDessus() && !feuilleOuverte()) rendreLaMain(origines.get(feuille), feuille);
        origines.delete(feuille);
      }
    }).observe(feuille, { attributes: true, attributeFilter: ['hidden'] });
  }
  let fermeeLe = -Infinity;
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.isComposing || (e.key !== 'Escape' && e.key !== 'Tab')) return;
    const dessus = fenetreDuDessus() || (auDessus() ? null : feuilleOuverte());
    if (!dessus) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (e.repeat) return;
      if (!dessus.matches('.sheet')) { fermerFenetre(); return; }
      // La feuille se ferme par un Retour, un peu plus tard : un 2e Échap pressé entre-temps quitterait la page.
      if (performance.now() - fermeeLe < 400) return;
      fermeeLe = performance.now();
      retour();
      return;
    }
    const arrets = [...dessus.querySelectorAll('button, a[href], input, select, textarea, summary, video[controls], [tabindex]')]
      .filter((x) => !x.disabled && x.tabIndex >= 0 && x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden');
    if (!arrets.length) { e.preventDefault(); return; }
    const [premier, dernier] = [arrets[0], arrets[arrets.length - 1]];
    const a = document.activeElement;
    const dehors = !dessus.contains(a);
    if (e.shiftKey ? (dehors || a === premier || !arrets.includes(a)) : (dehors || a === dernier)) {
      e.preventDefault();
      (e.shiftKey ? dernier : premier).focus();
    }
  });
}

// Double appui sur un bouton qui ouvre une fenêtre : le 2e toucher tombe sur la fenêtre à peine ouverte, au même
// endroit. Sur un petit écran (iPhone 15 dans Safari, 659 px de haut), il tombait sur « Garder Papote » de la fenêtre
// « Avant de partir » à peine ouverte : elle se refermait aussitôt (« Résilier » doublé = rien ne s'ouvre, « Merci de
// rester ») ; ailleurs, ce pouvait être le fond gris ou un autre bouton, choisi sans avoir lu. Ce 2e toucher est
// ignoré par la fenêtre (fond, boutons, croix) : moins d'une demi-seconde après le toucher qui l'a ouverte (pendant ce
// clic), à moins de 40 px.
const DOUBLE_MS = 500;
const DOUBLE_PX = 40;
let dernierToucher = null; // { x, y, t } du dernier clic de la page
// Le clic qu'une étiquette renvoie à sa case (sans position, juste après le vrai toucher) ne remplace pas ce dernier.
document.addEventListener('click', (e) => {
  if (!e.clientX && !e.clientY && dernierToucher && e.timeStamp - dernierToucher.t < 100) return;
  dernierToucher = { x: e.clientX, y: e.clientY, t: e.timeStamp, ev: e }; }, { capture: true, passive: true });

// Ce qui ne se coupe jamais en deux lignes : « Wi-Fi », et un guillemet, un « ! », un « ? » ou un « : » avec son mot (le « » » restait seul sur la
// dernière ligne : « Livebox-6A2F / » »). Un mot très long garde le droit de passer à la ligne.
// Le texte lu (textContent) ne change pas.
const SANS_COUPURE = /(« \S{1,22}(?: [!?])? »|« \S{1,22}|\S{1,22}(?: [!?])? »|\S{1,22} [!?:]|Wi-Fi)/;
export function poserSansCoupure(el, texte) {
  const morceaux = String(texte ?? '').split(SANS_COUPURE);
  if (morceaux.length === 1) { el.textContent = texte; return; }
  el.replaceChildren(...morceaux.map((m, i) => {
    if (!(i % 2)) return m;
    const s = document.createElement('span');
    s.className = 'sans-coupure';
    s.textContent = m;
    return s;
  }).filter(Boolean));
}

// Un mot à tiret ne se coupe jamais après son tiret : « Essai T- / 004 », « Marie- / Claude », « Wi- / Fi » (Tanguy, 29/12).
// Une seule règle pour toute la page, textes à venir compris : le mot est posé dans un <mot-entier> (nowrap, famille.css
// et admin.css). Balise à part : aucun style de « span » ne s'y applique. Le texte lu (textContent) ne change pas. Au-delà
// de 17 caractères (« Jean-Christophe-Alexandre »), le mot garde le droit de passer à la ligne.
const A_TIRET = /([^\s\-/@.,;:!?()«»"'’]+(?:-[^\s\-/@.,;:!?()«»"'’]+)+)/;
const motEntier = (m) => m.length <= 17 && /^[A-ZÀ-Þ]/.test(m);
function garderEntiers(noeud) {
  const parent = noeud.parentElement;
  if (!parent || !noeud.data.includes('-') || parent.closest('mot-entier, .sans-coupure, script, style, title, textarea, option, svg, [contenteditable]')) return;
  const morceaux = noeud.data.split(A_TIRET);
  if (!morceaux.some((m, i) => i % 2 && motEntier(m))) return;
  const bouts = morceaux.map((m, i) => {
    if (!(i % 2 && motEntier(m))) return m;
    const e = document.createElement('mot-entier');
    e.textContent = m;
    return e;
  }).filter(Boolean);
  // Rangée (flex, grille) : chaque bout y deviendrait une case à part, le texte reste donc d'un seul tenant.
  if (bouts.length > 1 && /flex|grid/.test(getComputedStyle(parent).display)) {
    const tout = document.createElement('texte-entier');
    tout.append(...bouts);
    noeud.replaceWith(tout);
  } else noeud.replaceWith(...bouts);
}
function garderEntiersDans(racine) {
  if (racine.nodeType === 3) { garderEntiers(racine); return; }
  if (racine.nodeType !== 1 || !racine.textContent.includes('-')) return;
  const noeuds = [];
  const marche = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
  while (marche.nextNode()) if (marche.currentNode.data.includes('-')) noeuds.push(marche.currentNode);
  noeuds.forEach(garderEntiers);
}
export function garderLesNomsEntiers() {
  garderEntiersDans(document.body);
  new MutationObserver((ms) => {
    for (const m of ms) {
      if (m.type === 'characterData') garderEntiers(m.target);
      else for (const n of m.addedNodes) if (n.isConnected) garderEntiersDans(n);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true });
}

// « Écrivez-nous à contact@mapapote.fr » : l'adresse se touche (elle ouvre la messagerie du téléphone), on n'a pas à
// la recopier (un message qui renvoie ailleurs donne le lien direct, Tanguy 07/12). Le texte lu ne change pas.
const ADRESSE_PAPOTE = 'contact@mapapote.fr';
function adresseTouchable(el) {
  const noeuds = [];
  const marche = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (marche.nextNode()) if (marche.currentNode.data.includes(ADRESSE_PAPOTE) && !marche.currentNode.parentElement.closest('a')) noeuds.push(marche.currentNode);
  for (const n of noeuds) {
    n.replaceWith(...n.data.split(ADRESSE_PAPOTE).flatMap((m, i) => {
      if (!i) return [m];
      const a = document.createElement('a');
      a.href = `mailto:${ADRESSE_PAPOTE}`;
      a.textContent = ADRESSE_PAPOTE;
      return [a, m];
    }).filter(Boolean));
  }
}

// Titre d'une fenêtre illustrée : chaque mot arrive à son tour (css/scenes.css). Le texte lu ne change pas.
function motAMot(h) {
  h.replaceChildren(...h.textContent.split(' ').flatMap((m, n) => {
    const s = document.createElement('span');
    s.className = 'mot-titre';
    s.style.setProperty('--n', n);
    s.textContent = m;
    return n ? [' ', s] : [s];
  }));
}
// Un numéro dans une phrase : en gras et d'un seul tenant.
function enGras(p, mot) {
  for (const n of [...p.childNodes]) {
    const i = n.nodeType === 3 ? n.data.indexOf(mot) : -1;
    if (i < 0) continue;
    const fort = document.createElement('strong');
    fort.className = 'phrase-numero';
    fort.textContent = mot;
    n.replaceWith(n.data.slice(0, i), fort, n.data.slice(i + mot.length));
    return;
  }
}

// Fenêtres qui parlent à la tablette d'une famille (extra.tablette : redémarrer, caméra, écran d'accueil, couper un réglage…) :
// l'appli passe à une autre famille (notification touchée), elles partent avec la première (01/01). Restées ouvertes, leur
// bouton agissait sur la tablette de l'autre famille.
const fenetresTablette = new Set();
export function fermerFenetresTablette() { const n = fenetresTablette.size; for (const f of [...fenetresTablette]) f(); return n; }

// Exportée pour l'admin (19/12) : ses fenêtres reprennent celles de l'appli des proches (dialogue.js, fenetreApp).
export function dialog(message, buttons, extra = null) {
  return new Promise((resolve) => {
    const back = document.createElement('div');
    back.className = 'dialog-back';
    const box = document.createElement('div');
    box.className = extra?.cls ? `dialog ${extra.cls}` : 'dialog';
    box.setAttribute('role', 'alertdialog');
    box.setAttribute('aria-modal', 'true');
    const origine = boutonDOrigine();
    const numero = ++numeroFenetre;
    const text = document.createElement('p');
    // Le nom lu : le titre, sinon la question ; l'explication est lue à la suite.
    const nommer = () => {
      const question = text.querySelector('.dialog-q');
      const nom = h.textContent ? h : question || text;
      const suite = nom === text || text.hidden ? null : nom === h ? text : text.querySelector('.dialog-d');
      nom.id = `fenetre-${numero}-nom`;
      box.setAttribute('aria-labelledby', nom.id);
      if (suite) { suite.id = `fenetre-${numero}-suite`; box.setAttribute('aria-describedby', suite.id); } else box.removeAttribute('aria-describedby');
    };
    const h = document.createElement('h2');
    h.className = 'dialog-title';
    h.textContent = extra?.title || '';
    // Sans titre : la première phrase, si elle est courte, est la question (en gras), la suite l'explique (plus
    // discrète). Le texte complet reste dans le même paragraphe, mot pour mot.
    let numeros = null;
    const poserTexte = (t) => {
      // (29/11) « Résiliation annulée : votre abonnement continue. » : le titre s'arrête aussi à « : ».
      let m = !extra?.title && /^(.{1,64}?(?:[?!.…]| :))\s+(\S[\s\S]*)$/.exec(t || '');
      // Première phrase trop longue pour la règle, mais message écrit en plusieurs lignes : la première ligne est le titre.
      if (!m && !extra?.title && /\n/.test(t || '')) m = /^([^\n]+)\n\s*(\S[\s\S]*)$/.exec(t);
      text.className = extra?.title ? '' : 'dialog-msg';
      numeros?.remove();
      numeros = null;
      if (!m) { poserSansCoupure(text, t); text.classList.toggle('seul', !extra?.title); } else {
        const q = document.createElement('span');
        q.className = 'dialog-q';
        poserSansCoupure(q, m[1]);
        // Explication en plusieurs idées (Tanguy, 14/12 : « infos entassées ») : un retour à la ligne dans le message
        // ouvre un nouveau petit paragraphe, une idée par paragraphe. Une marche à suivre (lignes « 1. », « 2. »…)
        // devient une liste d'étapes numérotées sous le texte (« il faut que ce soit 1/2/3 et pas un bloc de texte »).
        const morceaux = m[2].split(/\s*\n\s*/).filter(Boolean);
        const pas = morceaux.filter((x) => /^\d+\.\s/.test(x));
        const suites = morceaux.filter((x) => !/^\d+\.\s/.test(x)).map((morceau) => {
          const e = document.createElement('span');
          e.className = 'dialog-d';
          poserSansCoupure(e, morceau);
          return e;
        });
        const d = suites[0];
        text.replaceChildren(q, ...suites.flatMap((e) => [' ', e]));
        if (pas.length) {
          numeros = document.createElement('ol');
          numeros.className = 'dialog-etapes numeros';
          pas.forEach((x, i) => {
            const li = document.createElement('li');
            li.className = 'numero';
            li.innerHTML = `<span class="etape-num" aria-hidden="true">${i + 1}</span><span class="etape-texte"><strong></strong></span>`;
            // Un guillemet ne reste jamais seul en bout de ligne.
            poserSansCoupure(li.querySelector('strong'), x.replace(/^\d+\.\s+/, '').replace(/« /g, '«\u00a0').replace(/ »/g, '\u00a0»'));
            numeros.append(li);
          });
          if (text.isConnected) text.after(numeros);
        }
        // Une adresse e-mail dont parle la question : seule sur sa ligne, entre la question et l'explication,
        // entière pour qu'on puisse la relire (une adresse vraiment très longue passe à la ligne).
        if (extra?.adresse && d) {
          const a = document.createElement('span');
          a.className = 'dialog-adresse';
          a.textContent = extra.adresse;
          d.before(a, ' ');
        }
      }
      adresseTouchable(text);
      text.hidden = !t;
      nommer();
    };
    poserTexte(message);
    const row = document.createElement('div');
    row.className = extra?.stack ? 'dialog-buttons stack' : 'dialog-buttons';
    // Le toucher qui ouvre cette fenêtre (fenêtre ouverte pendant ce clic) : son double est ignoré.
    // Le 2e clic peut porter la même heure que le 1er (heure des évènements arrondie au dixième de milliseconde : double
    // clic rapide, vu en CI le 19/11 sur la poubelle d'un message en attente, la fenêtre se refermait) : « au même
    // instant ou après », et l'évènement qui a ouvert la fenêtre est reconnu à lui-même, pas à son heure.
    // (12/12) Fenêtre ouverte par le « change » d'un interrupteur (couper la lecture à voix haute…) : le toucher qui
    // l'a ouverte est le clic juste avant ; sans ça, le 2e toucher d'un double appui tombait sur le fond et la refermait.
    const ev = window.event;
    const ouvreur = ev?.type === 'click' && dernierToucher?.t === ev.timeStamp ? { ...dernierToucher, ev }
      : ev?.type === 'change' && dernierToucher && ev.timeStamp >= dernierToucher.t && ev.timeStamp - dernierToucher.t < 100
        ? { ...dernierToucher } : null;
    const doublon = (e) => !!ouvreur && e !== ouvreur.ev && e.timeStamp - ouvreur.t < DOUBLE_MS && e.timeStamp >= ouvreur.t
      && Math.hypot(e.clientX - ouvreur.x, e.clientY - ouvreur.y) < DOUBLE_PX;
    // Action en cours dans cette fenêtre (extra.tenir ; Tanguy, 29/12 : « éviter que quelqu'un parte ») : la croix, le
    // fond, Échap et le Retour du téléphone n'y font rien, elle bouge à peine pour dire « attendez ». Jamais bloqué :
    // au bout de TENIR_MS, « Fermer » revient, et la réponse s'affichera quand même quand elle arrive.
    let tenue = false;
    const close = (value, force = false) => {
      if (back.classList.contains('closing')) return;
      if (tenue && !force) {
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) box.animate?.([{ transform: 'none' }, { transform: 'scale(1.015)' }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
        return;
      }
      clearTimeout(brefMs);
      fenetresTablette.delete(oublier);
      ouvertes.splice(ouvertes.indexOf(demanderFermer), 1);
      back.classList.add('closing');
      setTimeout(() => back.remove(), 150);
      suivreFenetres(false);
      if (!fenetreDuDessus()) rendreLaMain(origine, back);
      resolve(value);
    };
    let oubliee = false;
    const oublier = () => { oubliee = true; close(false, true); };
    if (extra?.tablette) fenetresTablette.add(oublier);
    // Boutons changés juste après un toucher sur un bouton de cette fenêtre (api.boutons) : le 2e toucher d'un double
    // appui sur l'ancien bouton tomberait sur le nouveau au même endroit ; ignoré pendant une demi-seconde. Un
    // changement venu d'ailleurs (la tablette, le serveur) ne bloque rien, même juste après un toucher ailleurs dans
    // la page (CI WebKit, 20/11 : la fenêtre changée 0,4 s après un toucher sur l'accueil, son « OK » restait sourd).
    let nouveauxDepuis = -Infinity;
    let toucherIci = -Infinity; // dernier toucher sur un bouton de CETTE fenêtre
    let brefMs = 0; // « C'est fait » qui se referme tout seul
    let lente = null; // la ligne « c'est un peu long » de l'action en cours
    // Tient la fenêtre le temps d'une action : le bouton touché tourne, les autres attendent.
    const tenir = async (b, promesse) => {
      const boutons = [...row.children].filter((x) => !x.disabled);
      const champs = [...box.querySelectorAll('input, textarea, select')].filter((x) => !x.disabled);
      const mot = b.textContent;
      tenue = true;
      box.setAttribute('aria-busy', 'true');
      boutons.forEach((x) => { x.disabled = true; });
      champs.forEach((x) => { x.disabled = true; });
      b.classList.add('tourne');
      if (extra.mot) b.textContent = extra.mot;
      const long = setTimeout(() => {
        tenue = false;
        lente = document.createElement('p');
        lente.className = 'dialog-lente';
        lente.setAttribute('role', 'status');
        lente.textContent = 'C\'est un peu long. Vous pouvez fermer : la réponse s\'affichera quand elle arrivera.';
        row.before(lente);
      }, window.__papoteTenirMs || TENIR_MS);
      try { return await promesse; } finally {
        clearTimeout(long);
        lente?.remove();
        lente = null;
        tenue = false;
        box.removeAttribute('aria-busy');
        champs.forEach((x) => { x.disabled = false; });
        if (b.isConnected && row.contains(b)) {
          b.classList.remove('tourne');
          if (extra.mot) b.textContent = mot;
          boutons.forEach((x) => { x.disabled = false; });
        }
      }
    };
    // action(bouton) : le bouton agit sans fermer la fenêtre (elle change ensuite par l'api) ; sinon il la ferme.
    const poserBoutons = (liste) => {
      row.replaceChildren();
      for (const { label, value, cls, action, disabled, icone, sous } of liste) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = cls;
        b.disabled = !!disabled;
        b.textContent = label;
        if (sous) { // une ligne grise sous le mot du bouton
          const texte = document.createElement('span');
          texte.className = 'menu-texte';
          texte.textContent = label;
          texte.append(Object.assign(document.createElement('small'), { textContent: sous }));
          b.replaceChildren(texte);
        }
        if (icone) {
          const rond = document.createElement('span');
          const { href, fond } = dessin(icone);
          rond.className = `menu-icone${fond ? ` ${fond}` : ''}`;
          rond.setAttribute('aria-hidden', 'true');
          rond.innerHTML = `<svg><use href="${href}"/></svg>`;
          b.prepend(rond);
        }
        b.addEventListener('click', (e) => {
          if (doublon(e) || e.timeStamp - nouveauxDepuis < DOUBLE_MS || b.disabled) return;
          toucherIci = e.timeStamp;
          if (!action) { close(value); return; }
          const suite = action(b);
          if (extra?.tenir && typeof suite?.then === 'function') tenir(b, suite).catch((err) => { console.error(err); });
        });
        row.append(b);
      }
    };
    poserBoutons(buttons);
    // fondInerte : une fenêtre où l'on règle quelque chose ne se ferme pas d'un toucher à côté (barre lâchée dehors).
    // Admin (29/12) : une fenêtre où l'on écrit non plus (croix ou Annuler).
    back.addEventListener('click', (e) => {
      if (e.target !== back || extra?.fondInerte || doublon(e)) return;
      if (document.body.classList.contains('admin-body') && box.querySelector('input:not([type=hidden]), textarea, select')) return;
      demanderFermer();
    });
    // Croix, toucher à côté, Retour, Échap : la fenêtre peut se retenir (un réglage changé pas enregistré).
    // valeurCroix : la croix rend sa propre valeur, quand elle vaut une réponse et pas le Retour (fenetreSos).
    function demanderFermer(valeur = false) { if (!extra?.retenir?.()) close(valeur); }
    if (extra?.title) box.append(h);
    // Croix en haut à droite : ferme sans rien choisir, comme un toucher à côté de la fenêtre. Sur TOUTES les fenêtres
    // (Tanguy, 03/12 : « jamais bloqué », une croix ou un Retour partout, même quand il y a déjà « Annuler »).
    // Sauf quand la fenêtre a déjà son bouton « Fermer » : deux fois le même geste sous le même nom, c'est un doublon.
    if (extra?.croix || !buttons.some((b) => b.label === 'Fermer')) {
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'icon-btn dialog-croix';
      x.setAttribute('aria-label', 'Fermer');
      x.innerHTML = '<svg><use href="#i-close"/></svg>';
      x.addEventListener('click', (e) => { if (!doublon(e)) demanderFermer(extra?.valeurCroix); });
      box.append(x);
      // Croix ajoutée d'office : la marque est sur la croix, pas sur la fenêtre (les classes de la fenêtre servent de
      // repère à la revue mesurée : les changer faisait ressortir des textes déjà acceptés).
      if (extra?.croix) box.classList.add('avec-croix');
      else x.classList.add('ajoutee');
    }
    // Menu d'une personne : sa photo (ou son initiale), son prénom et son adresse en tête de la fenêtre.
    if (extra?.title && extra.tete) {
      const tete = document.createElement('div');
      tete.className = 'dialog-tete';
      const rond = document.createElement(extra.tete.photo ? 'img' : 'span');
      rond.className = 'dialog-tete-photo';
      if (extra.tete.photo) { rond.src = extra.tete.photo; rond.alt = ''; } else { rond.textContent = (extra.title.trim()[0] || '?').toUpperCase(); rond.setAttribute('aria-hidden', 'true'); }
      const qui = document.createElement('div');
      h.replaceWith(tete);
      qui.append(h);
      if (extra.tete.sous) { const s = document.createElement('p'); s.className = 'dialog-tete-sous'; s.textContent = extra.tete.sous; qui.append(s); }
      tete.append(rond, qui);
    }
    // « C'est fait » dans la fenêtre elle-même (Tanguy, 24/12 : « le c'est fait ferait mieux d'apparaître dans la
    // popup ») : la question ou le formulaire laisse la place à une coche verte, un titre court, une phrase au plus et
    // « OK ». Fenêtre refermée pendant l'envoi : elle se rouvre sur la réponse.
    // bref : la chose a disparu ou changé sous les yeux (photo supprimée, interrupteur) : la réponse se referme seule.
    const reponse = (titre, phrase, { icone, classe, boutons }) => {
      const croix = box.querySelector(':scope > .dialog-croix');
      extra = { ...extra, title: titre, adresse: null };
      poserSansCoupure(h, titre);
      poserTexte(phrase);
      row.className = 'dialog-buttons stack';
      box.replaceChildren(...[croix, icone && rondDessin(icone), h, text, row].filter(Boolean));
      box.className = `dialog${icone ? ' avec-icone' : ''} ${classe}${/\bdialog-admin\b/.test(extra.cls || '') ? ' dialog-admin' : ''}`;
      box.scrollTop = 0;
      poserBoutons(boutons);
      nouveauxDepuis = toucherIci; // le 2e toucher d'un double appui sur le bouton d'avant ne ferme pas la réponse
      (row.firstChild || croix)?.focus({ preventScroll: true });
    };
    const faite = (titre, phrase = '', { bref = false, sobre = false, garde = false } = {}) => {
      if (back.classList.contains('closing')) { if (!oubliee) fenetreFaite(titre, phrase); return; }
      // sobre : ni coche ni vert (arrêt après un décès). garde : pas de réseau, ce sera fait à son retour ; jamais « fait ».
      reponse(titre, phrase, { icone: garde ? 'sans-reseau' : sobre ? '' : 'check', classe: sobre || garde ? 'dialog-sobre' : `dialog-fait${bref ? ' bref' : ''}`, boutons: bref ? [] : [{ label: 'OK', value: true, cls: 'primary' }] });
      if (bref) brefMs = setTimeout(() => close(true), window.__papoteBrefMs || BREF_MS);
    };
    // L'échec aussi, dans la même fenêtre : « Fermer » et « Réessayer », qui refait la même action.
    const ratee = (titre, phrase, reessayer) => {
      if (back.classList.contains('closing')) return false;
      reponse(titre, phrase, { icone: iconeDe(`${phrase} ${titre}`), classe: 'dialog-rate', boutons: [
        ...(reessayer ? [{ label: 'Réessayer', cls: 'primary', action: reessayer }] : []),
        { label: 'Fermer', value: false, cls: reessayer ? 'secondary' : 'primary' },
      ] });
      // « Fermer » est là : la croix ferait double emploi.
      box.querySelector(':scope > .dialog-croix')?.remove();
      return true;
    };
    // Fenêtre qui change en restant ouverte (SOS : en cours, puis comment il s'est terminé) : titre, texte, boutons.
    extra?.api?.({
      titre: (t) => { h.textContent = t; if (!h.isConnected) box.prepend(h); nommer(); },
      texte: (t) => poserTexte(t),
      boutons: (liste) => {
        poserBoutons(liste);
        if (performance.now() - toucherIci < DOUBLE_MS) nouveauxDepuis = performance.now();
        row.firstChild?.focus();
      },
      fermer: (v) => close(v, true),
      ouverte: () => !back.classList.contains('closing'),
      faite,
      ratee,
      // Une marque sur la fenêtre (« Vérifier la caméra » : en attente, visage bien vu) : le dessin du haut la suit.
      classe: (nom, oui) => box.classList.toggle(nom, !!oui),
    });
    // Petit dessin en haut de la fenêtre (corbeille rouge pour supprimer, caméra pour appeler…) : on reconnaît la
    // question d'un coup d'œil.
    if (extra?.icone) {
      const rond = rondDessin(extra.icone, extra.danger);
      // Fenêtre à titre : le dessin passe au-dessus du titre.
      if (h.parentNode === box) h.before(rond); else box.append(rond);
      box.classList.add('avec-icone');
    }
    box.append(text);
    if (numeros) text.after(numeros);
    // Étapes numérotées (« Que faire ? ») : numéro, dessin du sprite de la page, phrase en gras, détail.
    if (extra?.etapes) {
      const ol = document.createElement('ol');
      ol.className = 'dialog-etapes';
      extra.etapes.forEach((e, i) => {
        const li = document.createElement('li');
        li.innerHTML = `<span class="etape-num">${i + 1}</span><svg class="etape-icone" aria-hidden="true"><use href="#${e.icone}"/></svg>`
          + `<span class="etape-texte"><span class="etape-rang">Étape ${i + 1}</span><strong></strong><span class="etape-detail"></span></span>`;
        // Un guillemet ne reste jamais seul en bout de ligne (« Chrome / » coupé en deux, vu le 03/12).
        const colle = (t) => String(t ?? '').replace(/« /g, '«\u00a0').replace(/ »/g, '\u00a0»');
        li.querySelector('strong').textContent = colle(e.titre);
        li.querySelector('.etape-detail').textContent = colle(e.texte);
        ol.append(li);
      });
      box.append(ol);
    }
    // État de la tablette (« Vérifier la tablette ») : une ligne par sujet, son dessin, son nom, puis ce qu'il en est.
    if (extra?.etat) {
      const ul = document.createElement('ul');
      ul.className = 'dialog-etat';
      for (const l of extra.etat) {
        const li = document.createElement('li');
        li.innerHTML = `<svg class="etat-icone" aria-hidden="true"><use href="#i-${l.icone}"/></svg><span class="etat-nom"></span><span class="etat-valeur"></span>`;
        li.querySelector('.etat-nom').textContent = l.nom;
        poserSansCoupure(li.querySelector('.etat-valeur'), l.valeur);
        ul.append(li);
      }
      box.append(ul);
    }
    // Photo de l'écran de la tablette (Dépanner) : l'image entière, dans un cadre.
    if (extra?.image) {
      const img = document.createElement('img');
      img.className = 'dialog-ecran';
      img.src = extra.image;
      img.alt = extra.imageAlt || '';
      text.before(img); // la photo d'abord, l'heure dessous
    }
    if (extra?.list) {
      const ul = document.createElement('ul');
      ul.className = 'dialog-list';
      for (const item of extra.list) {
        const li = document.createElement('li');
        li.textContent = item;
        ul.append(li);
      }
      box.append(ul);
    }
    for (const line of extra?.after || []) {
      const p = document.createElement('p');
      p.textContent = line;
      box.append(p);
    }
    // Contenu fait sur mesure (choix de l'écran d'accueil de la tablette) : posé entre le titre et les boutons.
    if (extra?.corps) box.append(extra.corps);
    // Fenêtre illustrée (« À faire », 29/12) : l'image sous la phrase, et sous le champ ou l'adresse s'il y en a.
    // corpsApres : le contenu (un message d'erreur) reste juste au-dessus des boutons.
    if (extra?.scene) {
      const dessus = extra.corps && !extra.corpsApres ? extra.corps : text;
      if (dessus !== text) text.after(dessus);
      dessus.after(extra.scene);
      box.classList.add('dialog-vivant');
      back.classList.add('vivant');
      motAMot(h);
    }
    if (extra?.gras) enGras(text, extra.gras);
    box.append(row);
    back.append(box);
    // Admin : une question posée pendant un parcours (<dialog> ouverte par showModal, au premier plan, le reste de la
    // page inerte) va DANS ce parcours, sinon elle serait dessous, ni visible ni touchable (relecture 19/12).
    const modale = /\bdialog-admin\b/.test(extra?.cls || '') && [...document.querySelectorAll('dialog[open]')].filter((d) => d.matches(':modal') && !d.classList.contains('attente-papote')).pop();
    // « Mamie vous appelle » à l'écran : une fenêtre qui s'ouvre d'elle-même attend dessous (famille.js, fenetresSousAppel).
    if (document.getElementById('incoming')?.hidden === false) back.classList.add('sous-appel');
    (modale || document.body).append(back);
    ouvertes.push(demanderFermer);
    back.fermer = demanderFermer;
    suivreFenetres(true);
    // Deux boutons côte à côte font la même largeur (Tanguy, 3/12). Si le mot le plus long ne tient pas dans une moitié
    // (« Annuler ma commande »), ils passent l'un sous l'autre, en pleine largeur : même taille aussi, le bouton
    // principal en haut.
    if (!extra?.stack && row.children.length > 1) {
      const ls = [...row.children].map((b) => b.getBoundingClientRect().width);
      if (Math.max(...ls) - Math.min(...ls) > 2) row.classList.add('stack', 'empiles');
    }
    // Petit écran : la fenêtre, plus haute que l'écran, défile à l'intérieur. Sans preventScroll, le bouton qui prend
    // la main (en bas) faisait défiler jusqu'à lui : on arrivait sur la fin du texte, titre et premières étapes coupés
    // (tests du 21/11, « Que faire ? » : Marc, Nadia, Paul). La fenêtre s'ouvre toujours sur son titre.
    // Rangée ou empilés : le bouton principal est le dernier, sauf quand il est mis à gauche (« Ajouter », 17/12).
    (extra?.focusPrincipal ? row.querySelector('.primary') : extra?.stack ? row.firstChild : row.lastChild)?.focus({ preventScroll: true });
    box.scrollTop = 0;
  });
}

// Les mêmes dessins en couleurs que les tuiles de l'accueil (index.html, il-…), quand la page les a : ailleurs (admin),
// le dessin au trait.
const ILLUSTRES = { photo: 'photo', video: 'video', call: 'call', message: 'message', agenda: 'agenda', camera: 'camera', gallery: 'photo', phone: 'phone', 'user-plus': 'invite' };
const DESSIN_FONDS = { video: 'video', call: 'call', photo: 'photo', gallery: 'photo', message: 'message', agenda: 'agenda', phone: 'phone', 'user-plus': 'invite' };

/** Dessin d'une fenêtre : { href, fond }, illustré s'il existe. fond : la classe de couleur de la tuile du même nom. */
export function dessin(icone) {
  const ill = ILLUSTRES[icone];
  if (!ill || !document.getElementById(`il-${ill}`)) return { href: `#i-${document.getElementById(`i-${icone}`) ? icone : 'help'}`, fond: '' };
  return { href: `#il-${ill}`, fond: `illustre${DESSIN_FONDS[icone] ? ` t-${DESSIN_FONDS[icone]}` : ''}` };
}

// Le petit dessin en haut d'une fenêtre.
function rondDessin(icone, danger = false) {
  const { href, fond } = dessin(icone);
  const rond = document.createElement('span');
  rond.className = `dialog-icone${danger ? ' danger' : ''}${icone === 'check' ? ' fait' : ''}${icone === 'manque' ? ' manque' : ''}${fond ? ` ${fond}` : ''}`;
  rond.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', href);
  svg.append(use);
  rond.append(svg);
  return rond;
}

/**
 * Fenêtre « C'est fait » : coche verte, titre court, une phrase au plus (« \n » : une idée par ligne), « OK ». La même
 * partout (Tanguy, 24/12). La fenêtre déjà ouverte se change sur place avec api.faite(titre, phrase) ou questionFaire.
 */
export function fenetreFaite(titre, phrase = '', { admin = false, api = null } = {}) {
  return dialog(phrase, [{ label: 'OK', value: true, cls: 'primary' }],
    { title: titre, icone: 'check', stack: true, cls: `dialog-fait${admin ? ' dialog-admin' : ''}`, api });
}

const TENIR_MS = 8000; // action plus longue : « Fermer » revient
const BREF_MS = 1600;

/** Réponse quand le réseau manque : l'action est gardée, elle n'est pas dite faite. */
export const GARDE = ['Pas de réseau pour le moment', 'Votre changement est gardé. Il se fera tout seul dès le retour du réseau.', { garde: true }];

/** Échec dit dans la fenêtre de l'action (faire() le lance). reessayer : false quand refaire ne servirait à rien. */
export class Rate extends Error {
  constructor(titre, phrase = 'Vérifiez la connexion de ce téléphone.', { reessayer = true } = {}) {
    super(titre);
    this.titre = titre;
    this.phrase = phrase;
    this.reessayer = reessayer;
  }
}

/**
 * Tout au même endroit (Tanguy, 24/12 puis 29/12) : la question, l'attente, « C'est fait » ou l'échec avec « Réessayer »,
 * dans une seule fenêtre qu'on ne quitte pas par mégarde pendant l'action.
 * faire() rend [titre, phrase, { bref }] ; rien : la fenêtre se ferme (la suite est déjà à l'écran) ; lance Rate : l'échec.
 * Fenêtre refermée par la personne pendant une action longue : la réponse s'ouvre dans une nouvelle fenêtre.
 * Rend true si l'action est faite, ou la valeur d'un autre choix si c'est un mot ('deces'). boutons : comme dialog, celui de l'action porte faire: true.
 */
export function fenetreFaire(message, boutons, extra, faire) {
  let api = null;
  let faite = false;
  let enCours = null;
  const lancer = () => {
    enCours = (async () => {
      try {
        const fait = await faire();
        faite = true;
        if (fait) api.faite(...fait); else api.fermer(true);
      } catch (err) {
        if (!(err instanceof Rate)) console.error(err); // un échec prévu est déjà noté là où il est arrivé
        const e = err instanceof Rate ? err : new Rate('L\'action n\'a pas pu se faire');
        const encore = e.reessayer ? lancer : null;
        if (!api.ratee(e.titre, e.phrase, encore)) {
          // La personne a refermé entre-temps : l'échec se dit quand même.
          await dialog(e.phrase, [{ label: 'Fermer', value: false, cls: 'primary' }], { title: e.titre, icone: iconeDe(`${e.phrase} ${e.titre}`), stack: true, cls: 'dialog-rate' });
        }
      }
    })();
    return enCours;
  };
  return dialog(message, boutons.map((b) => (b.faire ? { label: b.label, cls: b.cls, action: lancer } : b)),
    { mot: 'Un instant…', ...extra, tenir: true, api: (a) => { api = a; } })
    .then(async (choix) => { await enCours; return faite || (typeof choix === 'string' ? choix : false); });
}

/** « Supprimer… ? », « Inviter… ? » : la question d'askConfirm, suivie jusqu'à sa réponse (fenetreFaire). */
export function questionFaire(message, faire, okLabel = actionLabel(message), nonLabel = 'Annuler', adresse = null, plus = {}) {
  const danger = DANGER.test(message);
  return fenetreFaire(message, [
    { label: nonLabel, value: false, cls: 'secondary' },
    { label: okLabel, cls: danger ? 'primary danger-btn' : 'primary', faire: true },
  ], { icone: iconeDe(message), danger, adresse, ...plus }, faire);
}

/**
 * « Annuler ma commande » (30 premiers jours). Rend 'deces' si la famille dit que son proche est mort : pendant ces
 * 30 jours, rien ne permettait de le dire, et elle recevait les relances ordinaires (24/12).
 */
export function questionAnnulation(message, faire, qui) {
  return fenetreFaire(message, [
    { label: 'Annuler ma commande', cls: 'primary', faire: true },
    { label: 'Garder Papote', value: false, cls: 'secondary' },
    { label: `${qui} nous a quittés`, value: 'deces', cls: 'link' },
  ], { icone: iconeDe(message), stack: true }, faire);
}

// Le bouton reprend l'action demandée : « Supprimer… ? » → Supprimer.
function actionLabel(message) {
  if (message.startsWith('Se déconnecter')) return 'Se déconnecter';
  const word = message.split(/[\s ]/)[0];
  return /^[A-ZÉ][a-zéèêàç]+er$/.test(word) ? word : 'Confirmer';
}

const DANGER = /^(Supprimer|Quitter|Retirer|Refuser|Se déconnecter|Changer|Annuler l'invitation)/;

// Le dessin de la fenêtre dit de quoi parle la phrase, le même que la ligne ou la tuile du même sujet (passe de tous les
// logos, Tanguy, 25/12 : « T'as bien fait une passe, que tous les logos sont les bons ? »). La première règle qui va
// l'emporte : ce qu'on demande de faire, puis la panne de réseau, puis le sujet. « » : pas de dessin du tout.
const DESSINS = [
  [/^Nous sommes sincèrement désolés|Toutes nos pensées/, ''],
  // Une bonne nouvelle : la coche verte.
  [/^(Résiliation (annulée|enregistrée)|Commande annulée|Votre commande est annulée : aucun mois|Abonnement activé|Lien copié\. Collez|C'est noté :)/, 'check'],
  // Ce qu'on demande de faire.
  [/^Supprimer|^Effacer/, 'trash'],
  [/^Retirer le rôle|^Rendre .* responsable|^Seuls? .*responsables?/, 'bouclier'],
  [/^Retirer .* de la famille|^Quitter la famille|^Ce membre n'a pas pu être retiré|Un responsable vous a retiré|vous ne faites plus partie/, 'user-moins'],
  [/^Quitter|^Se déconnecter/, 'sortie'],
  [/n'a pas répondu|ne peut pas répondre/, 'manque'],
  [/^(Appeler|Rappeler) .* par téléphone/, 'phone'], [/^Appeler|^Rappeler/, 'call'],
  [/^Redémarrer/, 'tablette'], [/^La tablette ne s'allume plus/, 'plug'], [/^La tablette .* va (sonner|parler)/, 'son'],
  [/^Couper la lecture/, 'voix'], [/^Enlever le prochain rappel/, 'agenda'], [/^Couper ces rappels/, 'photo'],
  [/^Enlever le bouton « Raccrocher »/, 'phone'], [/^Enlever les (jeux|loisirs)/, 'jeux'],
  [/^Continuer sans photo/, 'camera'], [/^Continuer sans/, 'phone'],
  [/^(Une|La|Votre) (photo|vidéo).* déjà téléchargé|est déjà téléchargé/, 'download'],
  // La connexion d'abord : c'est elle qu'il faut regarder, quoi qu'on ait voulu faire.
  [/réseau sur ce téléphone|connexion (de ce téléphone|internet)|Vérifiez la connexion|La connexion est lente/, 'sans-reseau'],
  // Le sujet.
  [/^La suppression/, 'trash'],
  [/^Inviter|^Trop d'invitations|^Cette adresse e-mail|^Tapez votre adresse|invitation|e-mail (vient|de confirmation part)|^L'assistant ne répond pas/i, 'mail'],
  [/^Papote est en pause|abonnement|commande|^Payer/i, 'carte'],
  [/^L'appareil photo|caméra/, 'camera'],
  [/appel est en cours|est déjà en appel|recevoir d'appel|^L'appel /, 'call'],
  [/[Ll]e lien|^Lien copié|^Envoyez ce lien|^Tapez cette adresse/, 'copie'],
  [/^Le SMS/, 'phone'], [/^La fiche contact/, 'user-plus'], [/anniversaire/, 'gateau'],
  [/^Votre message|messages aujourd'hui/, 'message'],
  [/vidéo/, 'video'], [/[Pp]hoto/, 'photo'],
  [/notification/, 'bell'],
  [/famille|proches|rejoindre|^L'acceptation|^Le refus|^Le code|^Votre demande n'a pas été acceptée|^Changer le code/, 'famille'],
  [/tablette/, 'tablette'],
];
function iconeDe(message, sinon = 'help') {
  const texte = String(message || '').replace(/\u2019/g, '\'').replace(/\u2011/g, '-');
  const m = DESSINS.find(([r]) => r.test(texte));
  return m ? m[1] : sinon;
}

/** nonLabel : le mot du bouton qui renonce ; adresse : une adresse e-mail montrée seule sur sa ligne sous la question. */
/**
 * « Continuer sans numéro / photo ? » de « Vos informations » (Tanguy, 17/12) : « Ajouter » en bleu à gauche, « Continuer »
 * en blanc à droite. Renvoie 'continuer', 'ajouter', ou false (croix, fond : on reste sur le formulaire, rien ne part).
 */
export function fenetreContinuerSans(message) {
  return dialog(message, [
    { label: 'Ajouter', value: 'ajouter', cls: 'primary' },
    { label: 'Continuer', value: 'continuer', cls: 'secondary' },
  ], { icone: iconeDe(message), focusPrincipal: true });
}

export function askConfirm(message, okLabel = actionLabel(message), nonLabel = 'Annuler', adresse = null) {
  const danger = DANGER.test(message);
  return dialog(message, [
    { label: nonLabel, value: false, cls: 'secondary' },
    { label: okLabel, value: true, cls: danger ? 'primary danger-btn' : 'primary' },
  ], { icone: iconeDe(message), danger, adresse });
}

/**
 * « Supprimer mon compte » : une question, et une case pour emporter aussi ses envois (Tanguy, 28/12).
 * avecCase : la personne a une famille. faire(effacerEnvois) : l'action, suivie dans la même fenêtre (fenetreFaire).
 */
export function demanderSuppression(avecCase, faire) {
  let corps = null;
  if (avecCase) {
    corps = document.createElement('label');
    corps.className = 'case-effacer';
    corps.innerHTML = '<input type="checkbox"><span><strong>Effacer aussi mes photos et messages</strong><small>Sinon, la famille les garde.</small></span>';
  }
  return fenetreFaire('Supprimer votre compte ? Vous quitterez toutes vos familles. C\'est définitif.', [
    { label: 'Annuler', value: false, cls: 'secondary' },
    { label: 'Supprimer', cls: 'primary danger-btn', faire: true },
  ], { icone: 'trash', danger: true, corps }, () => faire(!!corps?.querySelector('input').checked));
}

/**
 * Réponse de la tablette à « Vérifier la tablette », telle qu'elle l'écrit (« Wifi « Maison », internet OK, carte SIM
 * présente (réseau 4G, Orange LTE bande 20 -97 dBm). Batterie 65 % (en charge). Version 2.99.135, canal normal. ») :
 * rendue en mots de tous les jours (Tanguy, 11/12 : « ça fait message pour un développeur »). Ni bande, ni dBm, ni
 * canal. null si la phrase n'est pas reconnue : elle est alors montrée telle quelle, comme avant.
 */
export function lireEtatTablette(texte) {
  const t = String(texte || '');
  const bat = t.match(/Batterie (\d+) ?%( \(en charge\))?/);
  if (!bat) return null;
  const wifi = t.match(/Wi-?fi « (.+?) »/i)?.[1] || '';
  const sim = /carte SIM présente/.test(t);
  const dbm = Number(t.match(/(-\d+) dBm/)?.[1]);
  const internet = !/pas d'internet/.test(t);
  const batterie = Number(bat[1]);
  const enCharge = !!bat[2];
  const version = t.match(/Version ([\d.]+\d)/)?.[1] || '';
  const lignes = [];
  if (wifi) lignes.push({ icone: 'wifi', nom: 'Wi-Fi', valeur: `« ${wifi} »` });
  if (sim) lignes.push({ icone: 'signal', nom: 'Carte SIM', valeur: !dbm ? 'En place' : dbm >= -100 ? 'Bon réseau' : dbm >= -110 ? 'Réseau moyen' : 'Réseau faible' });
  if (!wifi && !sim) lignes.push({ icone: 'wifi', nom: 'Connexion', valeur: internet ? 'Connectée' : 'Pas de connexion' });
  lignes.push({ icone: 'batterie', nom: 'Batterie', valeur: `${batterie} %${enCharge ? ', en charge' : ''}` });
  if (version) lignes.push({ icone: 'tablette', nom: 'Papote', valeur: `Version ${version}` });
  if (!internet) return { ok: false, titre: 'La tablette n\'a pas internet', texte: 'Vérifiez sur place sa connexion.', lignes };
  if (batterie < 25 && !enCharge) return { ok: false, titre: 'La batterie est faible', texte: 'Vérifiez sur place que son chargeur est bien branché.', lignes };
  return { ok: true, titre: 'La tablette va bien', texte: 'Elle vient de répondre.', lignes };
}

/**
 * Les autres réponses de la tablette dans Dépanner, écrites pour Tanguy (« Papote est revenue en 12 s, verrouillée sur
 * Papote », « SANS le mode kiosque (à vérifier) », « Ordre inconnu. ») : dites simplement à la famille (11/12).
 * Une phrase inconnue passe telle quelle.
 */
export function direReponseTablette(texte) {
  const t = String(texte || '');
  if (/a redémarré/.test(t)) return 'La tablette a redémarré. Papote est de retour.';
  if (/redémarrage trop ancienne/.test(t)) return 'La tablette n\'a pas redémarré : la demande était trop ancienne. Vous pouvez la refaire.';
  if (/^État indisponible/.test(t)) return 'La tablette a répondu, sans pouvoir donner son état. Réessayez dans un instant.';
  if (/^Ordre inconnu/.test(t)) return 'La tablette n\'a pas pu le faire.';
  return t;
}

/**
 * « Vérifier la caméra » (Réglages) : une seule fenêtre, qui change en restant ouverte (on prévient, on attend la
 * tablette, ce que sa caméra voit en direct, comment ça s'est fini).
 * etat : { titre, texte, boutons, attente, bien } ; boutons : [{ label, value, cls, action }] (action : ne ferme pas).
 * Renvoie { fin: Promise (croix, fond ou bouton qui ferme), maj(etat), ouverte() }.
 */
export function fenetreCamera(etat) {
  let api = null;
  let boutons = etat.boutons.map((b) => b.label).join('|');
  const poser = (e) => { api.classe('attente', e.attente); api.classe('bien', e.bien); };
  const fin = dialog(etat.texte, etat.boutons, {
    title: etat.titre, icone: 'camera', stack: true, croix: true, tablette: true, cls: 'dialog-camera', api: (a) => { api = a; },
  });
  poser(etat);
  return {
    fin,
    ouverte: () => !!api?.ouverte(),
    maj(e) {
      if (!api?.ouverte()) return;
      api.titre(e.titre);
      api.texte(e.texte);
      // Les mêmes boutons (« Terminer » pendant que la tablette donne des nouvelles, une fois par seconde) restent en
      // place : un toucher posé pendant qu'un bouton est remplacé serait perdu.
      const cle = (e.boutons || []).map((b) => b.label).join('|');
      if (cle !== boutons) { boutons = cle; api.boutons(e.boutons || []); }
      poser(e);
    },
  };
}

/**
 * Un réglage dans sa fenêtre (Tanguy, 29/12 : « c'est mieux une version popup, c'est plus aéré ») : son formulaire, avec
 * ses boutons « Annuler » / « Enregistrer ». retenir() : vrai si la croix, le Retour ou un toucher à côté ne ferment pas
 * (quelque chose a changé, la fenêtre le demande). Rend { fin, fermer() }.
 */
export function fenetreReglage(titre, form, { retenir, fondInerte = false }) {
  let api = null;
  const fin = dialog('', [], { title: titre, corps: form, croix: true, cls: 'dialog-reglage', retenir, fondInerte, api: (a) => { api = a; } });
  // La main va à la fenêtre, jamais à un champ : le clavier ne s'ouvre pas tout seul (Tanguy, 07/12).
  const boite = form.closest('.dialog');
  boite.tabIndex = -1;
  boite.focus({ preventScroll: true });
  return { fin, fermer: () => api.fermer(false) };
}

/** Fenêtre « La tablette va bien » : le titre, une phrase, puis une ligne par sujet. Croix, « OK » ou toucher à côté. */
export function fenetreEtatTablette(etat) {
  return dialog(etat.texte, [{ label: 'OK', value: true, cls: 'primary' }],
    { tablette: true, title: etat.titre, icone: etat.ok ? 'check' : 'tablette', etat: etat.lignes, after: etat.apres, cls: 'dialog-etat-tablette' });
}

/**
 * Détail du forfait de la tablette (bandeau de l'accueil, 14/12) : même dessin que « La tablette va bien ». appel : mot
 * du bouton « Appeler … par téléphone » (facultatif) ; rend 'tel' s'il est touché.
 */
export function fenetreForfait(etat, appel = '') {
  return dialog(etat.texte, [
    { label: 'OK', value: true, cls: 'primary' },
    ...(appel ? [{ label: appel, value: 'tel', cls: 'secondary' }] : []),
  ], { title: etat.titre, icone: etat.icone || 'forfait', etat: etat.lignes, cls: 'dialog-etat-tablette', stack: !!appel });
}

/** « Voir l'écran de la tablette » : la photo de son écran, l'heure, « OK ». Croix ou toucher à côté ferment aussi. */
export function fenetreEcranTablette(image, heure) {
  return dialog(`Photo prise à ${heure}. Elle n'est gardée nulle part.`, [{ label: 'OK', value: true, cls: 'primary' }],
    { tablette: true, title: 'L\'écran de la tablette', image, imageAlt: 'Ce que la tablette affiche en ce moment', cls: 'dialog-ecran-tablette', croix: true });
}

/** Le QR code de retour, à montrer au point relais (Tanguy, 29/12 : « une popup qui l'affiche, ça sera plus joli »). */
export function fenetreQrRetour(image) {
  return dialog('Montrez-le au point relais Mondial Relay, avec le colis. Il est aussi dans votre e-mail.', [{ label: 'OK', value: true, cls: 'primary' }],
    { title: 'QR code de retour', image, imageAlt: 'QR code de retour à montrer au point relais', cls: 'dialog-qr-retour', croix: true });
}

/**
 * Dépanner (Tanguy, 14/12 : « une popup à chaque fois ») : chaque réponse ou échec de la tablette dans une fenêtre,
 * jamais un texte en bas. Un titre, une phrase ; « Fermer » et « Réessayer » côte à côte, même taille, quand réessayer
 * a un sens, sinon « OK » seul. true si « Réessayer » est touché.
 */
export function fenetreDepanner(titre, texte, { reessayer = false, ok = false } = {}) {
  return dialog(texte, reessayer
    ? [{ label: 'Fermer', value: false, cls: 'secondary' }, { label: 'Réessayer', value: true, cls: 'primary' }]
    : [{ label: 'OK', value: false, cls: 'primary' }],
  { tablette: true, title: titre, icone: ok ? 'check' : /[Vv]érifiez la connexion/.test(texte) ? 'sans-reseau' : 'tablette', cls: 'dialog-etat-tablette', croix: true });
}

/** Appel très long : « Continuer » (principal) ou « Raccrocher ». true = raccrocher ; croix ou Retour = continuer. */
export function toujoursEnAppel(message) {
  return dialog(message, [
    { label: 'Raccrocher', value: true, cls: 'secondary' },
    { label: 'Continuer', value: false, cls: 'primary' },
  ], { title: 'Toujours là ?' });
}

/** Étape « Avant de partir » avant une résiliation : garder (principal) ou résilier quand même. */
export function avantDePartir({ intro, perdu, suite }, faire) {
  return fenetreFaire(intro, [
    { label: 'Garder Papote', value: false, cls: 'primary' },
    { label: 'Résilier quand même', cls: 'secondary', faire: true },
  ], { title: 'Avant de partir', list: perdu, after: suite, stack: true }, faire);
}

/**
 * SOS resté sans réponse (notification « <Prénom> a appuyé sur SOS ») : le nom, l'heure, et « Rappeler <Prénom> » en
 * premier, « Plus tard » dessous, même taille (Tanguy, 20/11 : « Oui avec une popup »). Rend true pour « Rappeler », 'non'
 * pour « Plus tard » ou la croix, false si la fenêtre part sans réponse (Retour, toucher à côté).
 */
// coupe : le SOS n'est jamais parti, internet était coupé sur la tablette (members/{uid}.sosRetard, 31/12).
export function fenetreSos(nom, quand, coupe = false, api = null) {
  const suite = coupe ? 'Internet était coupé, l\'appel n\'est pas parti.' : 'Personne n\'a pu répondre.';
  return dialog(quand ? `${quand}. ${suite}` : suite, [
    { label: `Rappeler ${nom}`, value: true, cls: 'primary' },
    { label: 'Plus tard', value: 'non', cls: 'secondary' },
  ], { title: `${nom} a appuyé sur SOS`, stack: true, cls: 'dialog-sos', valeurCroix: 'non', api });
}

/**
 * SOS suivi en direct (fiche de la tablette, members/{uid}.sos) : la même fenêtre, qui change en restant ouverte.
 * etat : { titre, texte, boutons } ; boutons : [{ label, value, cls, action, disabled }] (action : ne ferme pas).
 * Renvoie { fin: Promise (valeur du bouton qui ferme, false pour le fond), maj(etat) }.
 */
export function fenetreSosSuivie(etat) {
  let api = null;
  const fin = dialog(etat.texte, etat.boutons, {
    title: etat.titre, stack: true, cls: 'dialog-sos', api: (a) => { api = a; },
  });
  return {
    fin,
    maj(e) {
      if (!api?.ouverte()) return;
      api.titre(e.titre);
      api.texte(e.texte);
      if (e.boutons) api.boutons(e.boutons);
    },
    fermer() { api?.fermer(false); },
  };
}

/**
 * Invitation en attente (Tanguy, 14/12 : il manquait « Renvoyer ») : l'adresse entière sur sa ligne, la date du dernier
 * envoi, puis les deux gestes écrits en entier, l'un sous l'autre, même largeur. Rend 'renvoyer', 'annuler' ou false.
 */
export function fenetreInvitation(adresse, quand) {
  return dialog(`Invitation en attente.\n${quand}`, [
    { label: 'Renvoyer l’e-mail d’invitation', value: 'renvoyer', cls: 'primary' },
    { label: 'Annuler l’invitation', value: 'annuler', cls: 'secondary' },
  ], { icone: 'mail', adresse, stack: true, croix: true, cls: 'dialog-invitation' });
}

/** Menu d'actions (bouton « ⋯ ») : renvoie la valeur choisie, ou false si annulé. */
// icone : le petit logo rond (18/12) ; note : une phrase grise sous le titre, pour dire pourquoi un choix manque
// (rappels, 19/12). Une option peut avoir sous (ligne grise) et faire(), lancé pendant le toucher même : c'est ce qui
// permet au téléphone d'ouvrir une autre appli.
export function chooseAction(title, options, tete = null, icone = '', note = '') {
  let api = null;
  return dialog(note, [
    ...options.map((o) => ({ label: o.label, sous: o.sous, value: o.value, icone: o.icone, action: o.faire && (() => { api.fermer(o.value); o.faire(); }), cls: o.danger ? 'secondary action-danger' : 'secondary' })),
  ], { title, stack: true, cls: 'dialog-menu dialog-menu-croix' + (options.some((o) => o.icone) ? '' : ' dialog-menu-boutons') + (note ? ' dialog-menu-note' : ''), tete, croix: true, icone, api: (a) => { api = a; } });
}

/**
 * Sans photo : le dessin d'une grand-mère ou d'un grand-père, seulement quand le nom le dit en toutes lettres (Tanguy,
 * 29/12 : « pas sûr de la fiabilité »). Mot entier, jamais deviné d'après un prénom ; les deux à la fois (« Papi et
 * Mamie ») ou aucun : '' (l'initiale).
 */
export function dessinDuNom(nom) {
  const mots = ` ${String(nom || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ')} `;
  const elle = / (mamie|mamy|mami|meme|memere|grand mere) /.test(mots);
  const lui = / (papi|papy|pepe|pepere|grand pere) /.test(mots);
  return elle === lui ? '' : elle ? 'grand-mere' : 'grand-pere';
}

/**
 * « Changer de famille » (Tanguy, 29/12) : une carte par famille, celle qui est ouverte comprise (cochée). Dans chaque
 * carte, la photo de la personne ou son initiale, son nom, l'état de sa tablette. La fenêtre s'ouvre tout de suite ;
 * maj(fid, { photo, etat }) complète une carte quand sa réponse arrive, sans que rien ne bouge.
 * lignes : [{ fid, nom, ouverte, photo, etat }] ; etat : { texte, ok } ou null (pas encore su).
 * Rend { fin, maj } ; fin : le fid touché, ou false.
 */
export function fenetreFamilles(lignes) {
  const repere = document.createElement('span'); // retrouve la fenêtre que dialog() vient d'ouvrir
  const fin = dialog('', lignes.map((l) => ({ label: '', value: l.fid, cls: 'secondary famille-carte' })), {
    title: 'Changer de famille', stack: true, cls: 'dialog-menu dialog-menu-croix dialog-familles', croix: true, corps: repere,
  });
  const cartes = [...repere.closest('.dialog').querySelectorAll('.famille-carte')];
  repere.remove();
  const poser = (carte, { photo, etat }) => {
    const rond = carte.querySelector('.famille-photo');
    if (photo && !rond.querySelector('img.photo')) {
      const img = document.createElement('img');
      img.className = 'photo';
      img.alt = '';
      img.src = photo;
      rond.append(img); // par-dessus l'initiale ou le dessin
    }
    if (!etat) return;
    const e = carte.querySelector('.famille-etat');
    e.textContent = etat.texte;
    e.classList.toggle('ok', !!etat.ok);
    e.classList.add('su');
  };
  lignes.forEach((l, i) => {
    const carte = cartes[i];
    carte.innerHTML = '<span class="famille-photo"><span class="famille-initiale" aria-hidden="true"></span></span>'
      + '<span class="famille-qui"><span class="famille-nom"></span><span class="famille-etat"></span></span>'
      + (l.ouverte ? '<span class="famille-coche" aria-hidden="true"><svg><use href="#i-check"/></svg></span>' : '');
    carte.querySelector('.famille-initiale').textContent = l.initiale;
    carte.querySelector('.famille-nom').textContent = l.nom;
    const dessine = dessinDuNom(l.nom);
    if (dessine) {
      const img = document.createElement('img');
      img.alt = '';
      img.src = `icons/${dessine}.svg`;
      img.addEventListener('error', () => img.remove()); // l'initiale reste dessous
      carte.querySelector('.famille-photo').append(img);
    }
    if (l.ouverte) { carte.classList.add('ouverte'); carte.setAttribute('aria-current', 'true'); }
    poser(carte, l);
  });
  cartes[0].closest('.dialog').scrollTop = 0; // cartes remplies après l'ouverture : petit écran, toujours sur le titre
  return { fin, maj: (fid, infos) => { const i = lignes.findIndex((l) => l.fid === fid); if (i >= 0) poser(cartes[i], infos); } };
}

/**
 * « Ajouter à mon agenda » sur un rappel (Tanguy, 29/12, mon-agenda.js) : où le copier, et que c'est une copie.
 * ouvrir(ou) part pendant le toucher même : c'est ce qui permet au téléphone d'ouvrir l'agenda.
 */
export function fenetreMonAgenda(choix, verifierRepetition, ouvrir) {
  const NOMS = { google: 'Google Agenda', iphone: 'Agenda de l\'iPhone', fichier: 'Outlook ou un autre agenda' };
  let api = null;
  return dialog('C\'est une copie : si le rappel change dans Papote, votre agenda ne changera pas.', choix.map((ou) => ({
    label: NOMS[ou], cls: 'secondary', action: () => { ouvrir(ou); api.fermer(ou); },
  })), {
    title: 'Ajouter à mon agenda', stack: true, croix: true, cls: 'dialog-menu dialog-menu-croix dialog-menu-boutons dialog-menu-note dialog-mon-agenda',
    after: verifierRepetition ? ['Dans Google Agenda, vérifiez la répétition avant d\'enregistrer.'] : null, api: (a) => { api = a; },
  });
}

/**
 * Choisir une photo depuis une page entière (première ouverture, première photo ; Tanguy, 23/11) : deux grandes cases « Appareil photo » et « Galerie », une croix en haut à
 * droite pour fermer. Renvoie 'camera', 'gallery', ou false si fermé.
 */
export function choisirPhoto(titre) {
  return dialog('', [
    { label: 'Appareil photo', value: 'camera', icone: 'camera', cls: 'secondary photo-case' },
    { label: 'Galerie', value: 'gallery', icone: 'gallery', cls: 'secondary photo-case' },
  ], { title: titre, stack: true, cls: 'dialog-menu dialog-photo', croix: true });
}

export function notice(message) {
  return dialog(message, [{ label: 'OK', value: true, cls: 'primary' }], { icone: iconeDe(message, 'info') });
}

/**
 * « Que faire ? » quand la tablette ne répond plus (Tanguy, 20/11) : 3 étapes concrètes, chacune avec son numéro,
 * son dessin et une phrase courte en gras, puis « Dépanner la tablette » en dessous (banc du 19/11 : Julie et Sylvie
 * arrivaient dans Dépanner sans consigne). depuis : « 2 h »… Rend 'depanner' si la personne touche ce lien.
 */
export function queFaireTablette(nom, depuis) {
  // Le bandeau tient en une ligne (14/12) : depuis quand elle se tait se lit ici, sous le titre.
  return dialog(depuis ? `La tablette ne répond plus depuis ${depuis}.` : '', [
    { label: 'Compris', value: true, cls: 'primary' },
    { label: 'Plus d\'aide : dépanner la tablette', value: 'depanner', cls: 'link' },
  ], {
    title: 'Que faire ?', stack: true, cls: 'dialog-que-faire',
    etapes: [
      { icone: 'i-phone', titre: `Vous êtes loin ? Appelez ${nom} ou un voisin`, texte: 'Demandez de vérifier que la tablette est branchée et que son écran est allumé.' },
      { icone: 'i-plug', titre: 'Écran noir : il faut la rallumer', texte: 'Brancher le chargeur, puis appuyer 3 secondes sur le bouton d\'allumage, sur le côté.' },
      { icone: 'i-wifi', titre: 'Elle revient toute seule', texte: 'En quelques minutes. Ce message disparaît dès qu\'elle est reconnectée.' },
    ],
  });
}

/**
 * Caméra ou micro pas encore autorisé, ou bloqué (autorisations.js, Tanguy 2/12). Le bouton principal (« Autoriser »,
 * « Réessayer ») lance demander() pendant le toucher même : c'est ce qui permet au téléphone d'afficher sa propre
 * fenêtre. v : { titre, texte, etapes, bouton } ; repli : mot d'un 2e bouton (facultatif).
 * Rend { flux } si c'est autorisé, { err } si la demande échoue encore, 'repli', ou false (Annuler, fond).
 * garde(fermer) : reçoit de quoi fermer la fenêtre de l'extérieur (l'appel de Mamie qui ne sonne plus). Un flux
 * obtenu après la fermeture est aussitôt éteint (jamais de micro ou de caméra laissés allumés sans fenêtre).
 */
export function fenetreAutoriser(v, demander, repli = null, garde = null) {
  let api = null;
  const fenetre = dialog(v.texte, [
    { label: v.bouton, cls: 'primary', action: (b) => {
      if (b.disabled) return;
      b.disabled = true;
      demander().then((flux) => {
        if (api.ouverte()) api.fermer({ flux });
        else flux.getTracks().forEach((t) => t.stop());
      }, (err) => api.fermer({ err }));
    } },
    ...(repli ? [{ label: repli, value: 'repli', cls: 'secondary' }] : []),
    { label: 'Annuler', value: false, cls: repli ? 'link' : 'secondary' },
  ], {
    title: v.titre, stack: true, cls: v.etapes ? 'dialog-que-faire dialog-autoriser' : 'dialog-autoriser',
    etapes: v.etapes, icone: v.icone, api: (a) => { api = a; },
  });
  // Le mot du bouton à toucher en gras (« Autoriser », « Réessayer ») : c'est lui qu'on cherche des yeux. Le texte
  // lu reste le même, mot pour mot.
  const p = [...document.querySelectorAll('.dialog-autoriser > p')].pop();
  if (p && !p.querySelector('strong')) {
    const morceaux = p.textContent.split(/(«\s?[^»]+?\s?»)/);
    if (morceaux.length > 1) {
      p.replaceChildren(...morceaux.map((m) => {
        if (!/^«/.test(m)) return document.createTextNode(m);
        const fort = document.createElement('strong');
        fort.textContent = m;
        return fort;
      }));
    }
  }
  garde?.(() => api.fermer(false));
  return fenetre;
}

/**
 * Fenêtre avec un champ à remplir (numéro de portable, code reçu par SMS, 17/12) : corps posé entre le texte et les
 * boutons. boutons : comme dialog ({ label, cls, value } ou { label, cls, action(b, api) }). Rend la valeur de fermeture.
 * plus.scene : l'image (js/scenes.js) à la place du petit dessin rond.
 */
export function fenetreChamp(titre, texte, corps, boutons, icone = 'phone', plus = {}) {
  let api = null;
  return dialog(texte, boutons.map((b) => (b.action ? { ...b, action: (bouton) => b.action(bouton, api) } : b)), {
    title: titre, stack: true, icone: plus.scene ? null : icone, corps, cls: 'dialog-champ', tenir: true, ...plus, api: (a) => { api = a; },
  });
}

/** Marche à suivre en étapes (notifications à rouvrir…) : même dessin que « Que faire ? ». v : { titre, texte, etapes }. */
export function fenetreEtapes(v) {
  return dialog(v.texte, [{ label: 'Compris', value: true, cls: 'primary' }], {
    title: v.titre, stack: true, cls: 'dialog-que-faire', etapes: v.etapes, scene: v.scene,
  });
}

/**
 * Échec qui se réessaie (notifications, 13/12) : « Réessayer » relance reessayer() pendant le toucher même (le
 * navigateur n'affiche sa question d'autorisation que pendant un toucher). v : { titre, texte, etapes (facultatif) }.
 * Rend { fermer } pour la refermer de l'extérieur (la réponse du téléphone est arrivée entre-temps).
 */
export function fenetreReessayer(v, reessayer) {
  let api = null;
  dialog(v.texte, [
    { label: 'Réessayer', cls: 'primary', action: () => { api.fermer(false); reessayer(); } },
    { label: 'Fermer', value: false, cls: 'link' },
  ], { title: v.titre, stack: true, cls: v.etapes ? 'dialog-que-faire' : '', etapes: v.etapes, scene: v.scene, api: (a) => { api = a; } });
  return { fermer: () => { if (api?.ouverte()) api.fermer(false); } };
}

/** Message d'échec avec « Besoin d'aide ? » : rend 'aide' si la personne le touche. */
/**
 * Fiche contact téléchargée sur Android (Tanguy, 27/11) : Chrome n'affiche pas toujours de bouton « Ouvrir » en bas
 * de l'écran (« ça ne veut rien dire »). La notification « Téléchargement terminé » et l'app Fichiers existent sur
 * tous les Android : les 3 étapes passent par là, au même dessin que « Que faire ? ».
 */
export function etapesFicheContact(nom, fichier, nav = '') {
  // Où le fichier téléchargé se retrouve dépend du navigateur (03/12) : Chrome, Edge et Opera le montrent dans les
  // notifications ; Samsung Internet aussi, mais « Fichiers » s'y appelle « Mes fichiers » ; Firefox affiche lui-même
  // « Ouvrir » en bas de la page, et son menu ⋮ garde la liste des téléchargements. Avant : les mêmes étapes pour
  // tous, et « l'app Fichiers » à quelqu'un dont le téléphone n'a que « Mes fichiers ».
  const fichiers = nav === 'Samsung Internet' ? 'Mes fichiers' : 'Fichiers';
  const debut = nav === 'Firefox'
    ? [
      { icone: 'i-download', titre: 'Touchez « Ouvrir », en bas de l\'écran', texte: 'Firefox l\'affiche quand le téléchargement est fini.' },
      { icone: 'i-points', titre: 'Disparu ? Menu ⋮ de Firefox', texte: `Puis « Téléchargements », et touchez « ${fichier} ».` },
    ]
    : [
      { icone: 'i-bell', titre: 'Ouvrez vos notifications', texte: 'Faites glisser un doigt du haut de l\'écran vers le bas.' },
      { icone: 'i-download', titre: `Touchez « ${fichier} »`, texte: `Pas dans les notifications ? Ouvrez l'appli « ${fichiers} », puis Téléchargements.` },
    ];
  return dialog('Votre téléphone a téléchargé sa fiche contact. Pour l\'enregistrer :', [
    { label: 'Compris', value: true, cls: 'primary' },
  ], {
    title: `Enregistrer ${nom}`, stack: true, cls: 'dialog-que-faire',
    etapes: [...debut, { icone: 'i-user-plus', titre: 'Choisissez Contacts et validez', texte: `Le numéro ${deOuD(nom)}${nom} est alors dans vos contacts.` }],
  });
}

/**
 * « Installer l'appli » quand le navigateur n'ouvre pas sa propre fenêtre d'installation (Tanguy, 30/11) : le chemin
 * dépend du navigateur (Chrome, Samsung Internet, Safari ; les autres passent par Chrome ou Safari). Un seul message « Dans Chrome » envoyait
 * les autres au mauvais endroit. Mêmes 3 étapes dessinées que « Que faire ? ».
 */
export function etapesInstaller(ou, etapes, copier = false, titre = 'Installer Papote', scene = null) {
  // Navigateur dont on ne connaît pas le menu (Opera, DuckDuckGo, page ouverte dans Facebook…) : on copie l'adresse
  // pour l'ouvrir dans Chrome ou Safari. Rend 'copier' si la personne touche ce bouton.
  // copier === 'secours' (Chrome et Firefox sur iPhone) : les étapes d'abord, et de quoi passer par Safari si
  // « Sur l'écran d'accueil » n'est pas dans leur liste (frère de Tanguy sur Chrome, 2/12).
  let boutons = [{ label: 'Compris', value: true, cls: 'primary' }];
  if (copier === 'secours') boutons.push({ label: 'Introuvable ? Copier le lien pour Safari', value: 'copier', cls: 'link' });
  else if (copier) boutons = [{ label: 'Copier le lien', value: 'copier', cls: 'primary' }, { label: 'Fermer', value: false, cls: 'link' }];
  return dialog(ou, boutons, {
    title: titre, stack: true, cls: 'dialog-que-faire', etapes, scene,
  });
}

export function noticeAide(message) {
  return dialog(message, [
    { label: 'Besoin d\'aide ?', value: 'aide', cls: 'secondary' },
    { label: 'OK', value: true, cls: 'primary' },
  ], { icone: iconeDe(message, 'info') });
}

/** Bouton retour d'Android : ferme la dernière fenêtre ouverte comme « Annuler ». false s'il n'y en a pas. */
/**
 * Écran d'accueil de la tablette (14/12) : les deux accueils dessinés en grand, on touche celui qu'on veut (il
 * s'entoure de bleu), puis « Enregistrer ». Renvoie 'heure' ou 'visages', ou null si la fenêtre est fermée.
 */
export const ACCUEILS = [
  ['heure', 'Heure en grand', 'L\'heure, la date et «\u00a0Appeler\u00a0»'],
  ['visages', 'Proches à appeler', 'Les visages à toucher pour appeler'],
];
function dessinAccueil(id, bouton = 'Jeux') {
  const T = 'font-family="system-ui,sans-serif" font-weight="800"';
  const photo = (x, w, h) => `<rect x="${x}" width="${w}" height="${h}" fill="#bfdbfe"/><circle cx="${x + w - 26}" cy="30" r="13" fill="#fde047"/><path d="M${x} ${h}v-52c30-14 60-8 ${w / 2} 6s${w / 4} 14 ${w / 2} 2v44z" fill="#65a30d"/>`;
  const sos = (x, y) => `<rect x="${x - 25}" y="${y}" width="50" height="17" rx="8.5" fill="#ffe4e6"/><text x="${x}" y="${y + 12.5}" text-anchor="middle" font-size="10" fill="#be123c" ${T}>SOS</text>`;
  // Petit nuage et température, comme la météo de la tablette.
  const meteo = (x, y, t) => `<path transform="translate(${x} ${y}) scale(${t / 12})" d="M5 12a3.5 3.5 0 0 1 .6-6.95A5 5 0 0 1 15.2 6.2 3 3 0 0 1 15 12z" fill="#a8bdd6"/><text x="${x + t * 1.7}" y="${y + t * 0.93}" font-size="${t}" fill="#24212f" ${T}>14°</text>`;
  const jeux = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="#fff"/><text x="${x + w / 2}" y="${y + h / 2 + 3.7}" text-anchor="middle" font-size="10.5" fill="#3730a3" ${T}>${bouton}</text>`;
  if (id === 'heure') {
    return `<svg class="ac-dessin" viewBox="0 0 320 200" aria-hidden="true"><rect width="320" height="200" fill="#fdfaf5"/>${photo(142, 178, 200)}${sos(71, 16)}`
      + `<text x="71" y="84" text-anchor="middle" font-size="46" fill="#24212f" letter-spacing="-2" ${T}>10:30</text>`
      + `<text x="71" y="104" text-anchor="middle" font-size="12" fill="#524d5f" ${T}>Lundi 26 octobre</text>${meteo(42, 116, 15)}`
      + `<rect x="14" y="158" width="64" height="24" rx="12" fill="#15803d"/><text x="46" y="173.7" text-anchor="middle" font-size="10.5" fill="#fff" ${T}>Appeler</text>${jeux(82, 158, 54, 24)}</svg>`;
  }
  const carte = (x, coul, nom) => `<rect x="${x}" y="62" width="56" height="74" rx="8" fill="#fff"/><rect x="${x + 5}" y="67" width="46" height="46" rx="5" fill="${coul}"/><circle cx="${x + 28}" cy="85" r="9" fill="#fff" opacity=".9"/><path d="M${x + 12} 113c2-12 9-16 16-16s14 4 16 16z" fill="#fff" opacity=".9"/><text x="${x + 28}" y="129" text-anchor="middle" font-size="10" fill="#312e81" ${T}>${nom}</text>`;
  return `<svg class="ac-dessin" viewBox="0 0 320 200" aria-hidden="true"><rect width="320" height="200" fill="#fdfaf5"/>${photo(172, 148, 166)}${sos(86, 14)}`
    + `<text x="86" y="50" text-anchor="middle" font-size="8.5" fill="#524d5f" ${T}>Touchez un visage pour appeler</text>${carte(26, '#c7d2fe', 'Julie')}${carte(90, '#bbf7d0', 'Thomas')}`
    + '<circle cx="158" cy="99" r="8" fill="#eef2ff"/><path class="ac-trait" d="M156 95l4 4-4 4" fill="none"/>'
    + `<rect y="166" width="320" height="34" fill="#f1e7d8"/>${meteo(10, 177, 12)}`
    + `<text x="146" y="190" text-anchor="end" font-size="19" fill="#24212f" ${T}>10:30</text><rect x="153" y="174" width="1.2" height="18" fill="#d9cfc0"/><text x="160" y="187.5" font-size="10" fill="#524d5f" ${T}>Lundi 26 octobre</text>${jeux(260, 172, 54, 22)}</svg>`;
}
export function choisirAccueil(actuel, loisirs = false) {
  let choix = actuel === 'visages' ? 'visages' : 'heure';
  const corps = document.createElement('div');
  corps.className = 'ac-liste';
  corps.setAttribute('role', 'radiogroup');
  corps.setAttribute('aria-label', 'Écran d\'accueil de la tablette');
  const cases = ACCUEILS.map(([id, titre, detail]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ac-choix';
    b.dataset.accueil = id;
    b.setAttribute('role', 'radio');
    b.innerHTML = `${dessinAccueil(id, loisirs ? 'Loisirs' : 'Jeux')}<span class="ac-bas"><span class="ac-texte"><strong></strong><span></span></span><span class="ac-rond" aria-hidden="true"></span></span>`;
    b.querySelector('strong').textContent = titre;
    b.querySelector('.ac-texte span').textContent = detail;
    b.addEventListener('click', () => { choix = id; cocher(); });
    corps.append(b);
    return b;
  });
  const cocher = () => cases.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.accueil === choix)));
  cocher();
  return dialog('', [
    { label: 'Annuler', value: false, cls: 'secondary' },
    { label: 'Enregistrer', value: true, cls: 'primary' },
  ], { tablette: true, title: 'Écran d\'accueil', cls: 'dialog-accueil', croix: true, corps }).then((ok) => (ok ? choix : null));
}

/**
 * Une couche ouverte qui n'est pas une fenêtre (barre des réactions, reactions.js) : le Retour du téléphone la ferme
 * comme une fenêtre. Rend la fonction à appeler quand elle se ferme d'elle-même.
 */
export function garderOuverte(fermer) {
  const close = () => fermer();
  ouvertes.push(close);
  return () => { const i = ouvertes.indexOf(close); if (i >= 0) ouvertes.splice(i, 1); };
}

export function fermerFenetre() {
  const close = ouvertes[ouvertes.length - 1];
  if (!close) return false;
  close(false);
  return true;
}

/** Famille changée ou perdue : toutes les questions se ferment, sauf le SOS et une action déjà en route (elle se tient). */
export function fermerQuestions() {
  const toutes = [...document.querySelectorAll('.dialog-back:not(.closing)')];
  for (const close of [...ouvertes].reverse()) if (!toutes.find((b) => b.fermer === close)?.querySelector('.dialog-sos, [aria-busy=true]')) close(false);
}

/** Retour arrière qui fermerait l'app : on demande d'abord. true = quitter. */
export function demanderQuitter() {
  return dialog('Voulez-vous quitter Papote ?', [
    { label: 'Rester', value: false, cls: 'secondary' },
    { label: 'Quitter', value: true, cls: 'primary' },
  ], { icone: 'sortie' });
}

/**
 * Rien ne surgit (cohérence, 24/11) : dans une liste que l'app redessine en entier à chaque nouveauté, seule la ligne
 * vraiment nouvelle arrive en fondu. cles : une clé par enfant, dans l'ordre (null = jamais animée, par exemple mon
 * propre message, déjà à l'écran en gris). Plus de 3 nouvelles lignes d'un coup dans une liste déjà dessinée (changement
 * de famille) : rien ne bouge, pour que la liste ne clignote jamais.
 * Premier dessin d'une liste à l'écran (Tanguy, 1/12 : « rien n'arrive brut, même si c'est déjà chargé ») : ses
 * premières lignes arrivent l'une après l'autre, à 60 ms d'écart (les 6 premières, le reste avec la 6e).
 */
const dejaVues = new WeakMap();
const enArrivee = new WeakMap(); // liste → Map(clé → heure de début du fondu)
const DUREE_ARRIVEE = 300;
const cleDe = new WeakMap(); // ligne → sa clé (posée par fonduNouveaux)

/**
 * Rien ne saute (03/12, balayage fluide.js) : une liste redessinée où des lignes changent de place (ordre d'appel
 * réordonné, ligne retirée ou ajoutée au-dessus, photo supprimée) : chaque ligne glisse de son ancienne place à la
 * nouvelle au lieu d'y sauter. À appeler juste AVANT de redessiner : rend la fonction à appeler juste après.
 * Les lignes sont reconnues par leur clé (fonduNouveaux) ou leur data-uid. L'état ne change pas : seul le dessin glisse.
 */
export function glisserDebut(liste) {
  if (!liste || !liste.animate || liste.offsetParent === null || matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const cle = (e) => cleDe.get(e) ?? e.dataset.uid ?? null;
  const avant = new Map();
  for (const e of liste.children) { const k = cle(e); if (k != null) avant.set(k, e.getBoundingClientRect()); }
  return () => {
    if (!avant.size) return;
    for (const e of liste.children) {
      const r0 = avant.get(cle(e));
      if (!r0) continue;
      const r = e.getBoundingClientRect();
      const dx = r0.left - r.left;
      const dy = r0.top - r.top;
      if (Math.abs(dx) < 2 && Math.abs(dy) < 2) continue;
      e.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2, .7, .2, 1)' });
    }
  };
}
export function fonduNouveaux(liste, cles) {
  [...liste.children].forEach((e, i) => { if (cles[i] != null) cleDe.set(e, cles[i]); });
  const avant = dejaVues.get(liste);
  dejaVues.set(liste, new Set(cles.filter((c) => c != null)));
  // Page rechargée : la copie de la page est encore dessus (rafraichir.js). Ces lignes étaient déjà à l'écran, elles n'arrivent pas
  // une deuxième fois (Tanguy, 29/12 : « c'est l'ancien message qui a un effet »).
  if (document.getElementById('rafraichir')) return;
  const debuts = enArrivee.get(liste) || new Map();
  enArrivee.set(liste, debuts);
  const maintenant = performance.now();
  if (!avant) {
    // Liste vide ou pas à l'écran : rien à faire arriver (et la prochaine ligne sera une vraie nouvelle).
    if (liste.offsetParent === null) return;
    [...liste.children].forEach((e, i) => {
      if (cles[i] != null) debuts.set(cles[i], maintenant + Math.min(i, 5) * 60);
      e.classList.add('arrive');
      e.style.animationDelay = `${Math.min(i, 5) * 60}ms`;
    });
    return;
  }
  for (const [c, t] of debuts) if (maintenant - t >= DUREE_ARRIVEE) debuts.delete(c);
  const enfants = [...liste.children];
  const nouvelles = enfants.map((e, i) => [e, cles[i]]).filter(([, c]) => c != null && !avant.has(c));
  // Liste pas à l'écran (autre page ouverte) : rien à animer, sinon le fondu partirait plus tard, à l'ouverture de la page.
  if (nouvelles.length <= 3 && liste.offsetParent !== null) for (const [, c] of nouvelles) debuts.set(c, maintenant);
  // La liste est parfois redessinée 2 ou 3 fois de suite (heure du serveur, « Vu ») : la ligne en train d'arriver
  // reprend son fondu là où il en était, au lieu d'être coupée net.
  enfants.forEach((e, i) => {
    const t = debuts.get(cles[i]);
    if (t == null) return;
    e.classList.add('arrive');
    if (maintenant !== t) e.style.animationDelay = `${Math.round(t - maintenant)}ms`;
  });
}

/**
 * Rien ne disparaît d'un coup (24/11) : la ligne qu'on vient de supprimer s'efface et se referme en 0,2 s avant que la
 * liste soit redessinée. revenir() la remet si la suppression échoue. Sans animation si le téléphone les a coupées.
 */
export function partir(ligne) {
  if (!ligne || !ligne.isConnected || matchMedia('(prefers-reduced-motion: reduce)').matches) return { fini: Promise.resolve(), revenir() {} };
  const avant = ligne.getAttribute('style');
  ligne.style.height = `${ligne.offsetHeight}px`;
  ligne.offsetHeight; // la hauteur de départ est prise en compte avant de la réduire
  ligne.classList.add('part');
  ligne.style.height = '0px';
  return {
    fini: new Promise((r) => setTimeout(r, 220)),
    revenir() { ligne.classList.remove('part'); if (avant === null) ligne.removeAttribute('style'); else ligne.setAttribute('style', avant); },
  };
}

// L'heure comme on la dit : « 9 h 30 », « 21 h » (Tanguy, 27/11 : plus de « 09:30 »). Une date, ou un texte « 09:30 ».
// Rien de brusque (01/12) : un bloc qui grandit ou rétrécit (réglage qui s'ouvre, qui se referme) le fait en
// douceur, au lieu de pousser d'un coup tout ce qui est dessous. L'état change tout de suite (changer()), seule la
// hauteur glisse : rien n'attend la fin du mouvement.
export function hauteurDouce(el, changer) {
  const avant = el.getBoundingClientRect().height;
  changer();
  if (!el.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const apres = el.getBoundingClientRect().height;
  if (!avant || !apres || Math.abs(apres - avant) < 4) return;
  const garde = el.style.overflow;
  el.style.overflow = 'hidden';
  const a = el.animate([{ height: `${avant}px` }, { height: `${apres}px` }], { duration: 220, easing: 'ease-out' });
  const fin = () => { el.style.overflow = garde; };
  a.onfinish = fin;
  a.oncancel = fin;
}

// Une longue liste (Tanguy, 31/12 : 4 ou 5 lignes au plus) : cinq lignes, puis « Voir les N autres », qui ouvre le reste en
// douceur et s'en va. Le bouton est après la liste, pas dedans. À appeler une fois les lignes posées, avant fonduNouveaux
// (cles) : une ligne toute neuve qui tomberait sous le bouton ouvre la liste, sinon elle semblerait ne pas être arrivée.
const LIGNES_COURTE = 5;
const listesOuvertes = new WeakSet();
const boutonsDeListe = new WeakMap();
export function listeCourte(ul, { cles = [], dernier = 'Voir le dernier' } = {}) {
  const lignes = [...ul.children];
  const avant = dejaVues.get(ul);
  if (avant && cles.some((c, i) => i >= LIGNES_COURTE && c != null && !avant.has(c))) listesOuvertes.add(ul);
  const reste = listesOuvertes.has(ul) ? 0 : Math.max(0, lignes.length - LIGNES_COURTE);
  lignes.forEach((li, i) => { li.hidden = reste > 0 && i >= LIGNES_COURTE; });
  let b = boutonsDeListe.get(ul);
  if (!b) {
    if (!reste) return;
    b = document.createElement('button');
    b.type = 'button';
    b.className = 'secondary voir-autres';
    b.addEventListener('click', () => ouvrirListe(ul));
    boutonsDeListe.set(ul, b);
    ul.after(b);
  }
  b.hidden = !reste;
  b.textContent = reste > 1 ? `Voir les ${reste} autres` : dernier;
}
function ouvrirListe(ul) {
  listesOuvertes.add(ul);
  const cachees = [...ul.children].filter((li) => li.hidden);
  hauteurDouce(ul, () => { for (const li of cachees) { li.classList.remove('arrive'); li.hidden = false; } });
  const b = boutonsDeListe.get(ul);
  if (b) b.hidden = true;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (const li of cachees) li.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
  }
  // Le bouton touché disparaît : le lecteur d'écran et le clavier continuent sur la première ligne révélée.
  cachees[0]?.querySelector('button, a')?.focus({ preventScroll: true });
}
/** Ligne visée par une notification : si elle est sous « Voir les N autres », la liste s'ouvre. Rend la ligne. */
export function ligneVisible(li) {
  if (li?.hidden) ouvrirListe(li.parentElement);
  return li;
}
/** Page rouverte : la liste revient à cinq lignes. */
export function refermerListe(ul) { if (listesOuvertes.delete(ul)) listeCourte(ul); }
/** Le bouton suit sa liste quand un onglet la cache. */
export function boutonDeListe(ul, cache) {
  const b = boutonsDeListe.get(ul);
  if (b) b.hidden = cache || ![...ul.children].some((li) => li.hidden);
}

// Un bloc qui s'ouvre ou se replie sous son bouton : la hauteur glisse et le contenu s'efface, puis fait() pose l'état.
const REPLI_MS = 200;
export function replier(blocs, fait) {
  const anims = matchMedia('(prefers-reduced-motion: reduce)').matches ? [] : blocs.filter((b) => b.animate && b.offsetHeight).map((b) => {
    const style = getComputedStyle(b);
    const garde = b.style.overflow;
    b.style.overflow = 'hidden';
    const a = b.animate([
      { height: `${b.offsetHeight}px`, minHeight: 0, opacity: 1, marginTop: style.marginTop, marginBottom: style.marginBottom, paddingTop: style.paddingTop, paddingBottom: style.paddingBottom },
      { height: 0, minHeight: 0, opacity: 0, marginTop: 0, marginBottom: 0, paddingTop: 0, paddingBottom: 0 },
    ], { duration: REPLI_MS, easing: 'ease-out', fill: 'forwards' });
    return { a, b, garde };
  });
  const finir = () => { fait(); for (const { a, b, garde } of anims) { a.cancel(); b.style.overflow = garde; } };
  if (!anims.length) { finir(); return; }
  // Une minuterie, pas onfinish : une page cachée entre-temps ne laisse jamais le bloc à moitié replié.
  setTimeout(finir, REPLI_MS);
}

/** « Réessayer » sous un message d'échec (Tanguy, 31/12 : partout où quelque chose peut ne pas se charger). */
export function boutonReessayer(faire, cls = '') {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `secondary reessayer ${cls}`.trim();
  b.textContent = 'Réessayer';
  b.addEventListener('click', (e) => { e.stopPropagation(); faire(b); });
  return b;
}

// Un écran entier (appel) qui s'en va : un voile de sa couleur s'efface à sa place, sans rien retarder.
export function voileSortie(couleur) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const v = document.createElement('div');
  v.className = 'voile-sortie';
  v.setAttribute('aria-hidden', 'true');
  v.style.background = couleur;
  document.body.append(v);
  setTimeout(() => v.remove(), 260);
}

export function heureFr(v) {
  let h; let m;
  if (v instanceof Date) { h = v.getHours(); m = v.getMinutes(); } else { [h, m] = String(v || '').split(':').map(Number); }
  if (!Number.isFinite(h)) return String(v || '');
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}

// « de Jeanne », « d'Anne », « d'Henri » : l'élision devant une voyelle ou un h (Tanguy, 27/11).
export const deOuD = (nom) => (/^[aeiouyhàâäéèêëîïôöùûü]/i.test(String(nom || '').trim()) ? 'd\'' : 'de ');
// « que Mamie », « qu'Essai T-004 » (29/12).
export const queOuQu = (nom) => (deOuD(nom) === 'de ' ? 'que ' : 'qu\'');

// Appui long sur une photo, une vidéo ou un message (Tanguy, 07/12 : « si on reste appuyé, une action doit être
// proposée ») : au bout d'une demi-seconde sans bouger, actions() ouvre son menu, le doigt encore posé. Le doigt qui
// bouge (défilement) annule. L'élément s'enfonce un peu pendant l'appui : on voit qu'il se passe quelque chose. Le menu
// du téléphone (« Télécharger l'image », loupe de l'iPhone) n'apparaît plus par-dessus ; clic droit sur ordinateur :
// le même menu.
// Le doigt levé ensuite produit un clic là où il est : sur le voile du menu qui vient de s'ouvrir, ce clic le
// refermait aussitôt (vu à l'essai du 07/12). Ce clic-là est avalé, et lui seul : le premier qui suit le doigt levé.
let avalerClic = null; // { jusqua } : le clic du doigt levé après un appui long n'agit pas
// Un nouveau doigt posé : le doigt de l'appui long est forcément levé, rien n'est plus à avaler. Sans cela, quand le
// téléphone annule le toucher avant d'ouvrir le menu (aucun doigt levé ne suit), le premier toucher d'après, sur
// « Supprimer » par exemple, ne faisait rien (relecture du 07/12).
document.addEventListener('pointerdown', () => { avalerClic = null; }, true);
document.addEventListener('pointerup', () => { if (avalerClic && !avalerClic.jusqua) avalerClic.jusqua = performance.now() + 500; }, true);
document.addEventListener('pointercancel', () => { if (avalerClic && !avalerClic.jusqua) avalerClic.jusqua = performance.now() + 500; }, true);
document.addEventListener('click', (e) => {
  if (!avalerClic) return;
  const encore = !avalerClic.jusqua || performance.now() < avalerClic.jusqua;
  avalerClic = null;
  if (encore) { e.preventDefault(); e.stopPropagation(); }
}, true);
// La page figée pendant qu'un appui long a pris et que le doigt est encore posé (Tanguy, 22/12 : « si on reste appuyé et
// qu'on scrolle un peu en même temps il y a un double mouvement »). Le geste commencé sur la carte faisait encore défiler
// la page sous le voile : la carte s'en allait derrière sa copie, on voyait la même photo deux fois, décalée. Figée (le
// doigt qui bouge ne fait plus défiler, et html.page-figee de famille.css), la page ne bouge plus jusqu'au doigt levé ;
// le menu reste ouvert.
const LEVES = ['touchend', 'touchcancel', 'pointerup', 'pointercancel'];
function figerPage() {
  const html = document.documentElement;
  if (html.classList.contains('page-figee')) return;
  html.classList.add('page-figee');
  const bloquer = (e) => { if (e.cancelable) e.preventDefault(); };
  const liberer = () => {
    html.classList.remove('page-figee');
    window.removeEventListener('touchmove', bloquer, { capture: true, passive: false });
    for (const t of LEVES) window.removeEventListener(t, liberer, true);
  };
  window.addEventListener('touchmove', bloquer, { capture: true, passive: false });
  for (const t of LEVES) window.addEventListener(t, liberer, true);
}
export function appuiLong(el, actions, { ignorer = 'button.icon-btn, .bubble-del, .read-badge, a, input, video' } = {}) {
  let minuteur = null;
  let depart = null;
  let fait = -Infinity;
  el.classList.add('appui-long');
  // La page qui défile pendant l'appui (doigt qui glisse, ou liste encore lancée) annule l'appui long, même si le doigt,
  // lui, n'a presque pas bougé sur la carte.
  const defile = () => { if (minuteur) arreter(); };
  const arreter = () => {
    clearTimeout(minuteur);
    minuteur = null;
    el.classList.remove('appui');
    document.removeEventListener('scroll', defile, true);
  };
  const lancer = (doigtPose) => {
    arreter();
    fait = performance.now();
    if (doigtPose) { avalerClic = { jusqua: 0 }; figerPage(); }
    try { navigator.vibrate?.(12); } catch (e) { /* rien */ }
    actions();
  };
  el.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || e.target.closest?.(ignorer)) return;
    arreter();
    depart = { x: e.clientX, y: e.clientY };
    el.classList.add('appui');
    minuteur = setTimeout(() => lancer(true), 500);
    document.addEventListener('scroll', defile, { capture: true, passive: true });
  });
  el.addEventListener('pointermove', (e) => {
    if (minuteur && depart && Math.hypot(e.clientX - depart.x, e.clientY - depart.y) > 10) arreter();
  });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(t, () => { if (minuteur) arreter(); });
  el.addEventListener('contextmenu', (e) => {
    if (e.target.closest?.(ignorer)) return;
    e.preventDefault();
    // Le téléphone a vu l'appui long avant nous : même menu (le doigt peut être encore posé) ; clic droit : pareil.
    if (performance.now() - fait > 800) lancer(e.pointerType === 'touch' || !!minuteur);
  });
}
