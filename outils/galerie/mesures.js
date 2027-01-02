// Revue mesurée (24/11/2026) : chaque écran, en téléphone ET en ordinateur, est mesuré dans le navigateur au lieu d'être
// jugé à l'œil sur une capture. Sept mesures :
//   boutons     boutons d'un même groupe de hauteurs différentes
//   largeurs    boutons côte à côte de largeurs différentes (3/12 ; appli et site, pas l'admin)
//   alignement  blocs empilés décalés de quelques pixels, ou voisins d'une même ligne ni en haut, ni au milieu, ni en bas
//   colles      deux blocs l'un sous l'autre sans espace (moins de 4 px)
//   gras        texte en gras sur 3 lignes ou plus (hors titres)
//   long        explication de 4 lignes ou plus
//   deux-lignes bouton dont le mot passe sur deux lignes
//   doublon     la même phrase affichée deux fois sur le même écran
//   coupe       bouton trop étroit pour son mot (27/11 : l'appli est aussi mesurée en 360 et 320 px)
//   sous-entete premier bloc (carte, bulle, bouton) à moins de 12 px sous le haut de page de l'appli (09/12)
//   touche-bord bouton dont le mot est à moins de 5 px de son bord, à gauche ou à droite (09/12)
//   case        case à cocher ou rond dont le milieu n'est pas en face de la première ligne de sa phrase (à 2 px, 5/12) ;
//               un interrupteur peut aussi être centré sur tout son texte (titre + détail d'une ligne de réglage)
//   libelle-valeur  libellé et valeur côte à côte (dt / dd, th / td, .ligne-kv…) dont les premières lignes ne sont pas
//               sur la même ligne de base (à 2 px, 5/12) ; libellé au-dessus de sa valeur (téléphone) : pas mesuré
//   champ       ligne en saisie : libellé, champ, unité et ✓ ✕ centrés ensemble ; en lecture : crayon en face de la valeur
//               (à 2 px, 08/12)
//   rangee-texte    rangée icône + texte + bouton ou lien côte à côte : milieu de l'icône et du bouton en face du milieu
//               de la première ligne du texte (à 2 px, 5/12)
// Un écart = une signature (mesure, élément, texte, taille d'écran) : le même défaut sur 40 écrans compte une fois, avec
// une capture de la première fois (sortie/mesures/). Les écarts regardés et acceptés sont dans mesures-acceptes.txt
// (« partie | mesure | taille | début de la signature | pourquoi ») ; tout autre écart fait échouer le balayage.
//   node galerie.js --mesures [vitrine admin famille] [--admin=<branche|dossier>]
'use strict';

const fs = require('fs');
const path = require('path');

// Par partie : ce qui n'est pas un « vrai bouton » (liens, lignes de liste, icônes…), et où un long texte est normal.
const REGLAGES = {
  vitrine: {
    pasBouton: '.ps-bouton, .ps-fermer, nav a:not(.bouton), footer a, .menu-bouton, summary',
    texteLibre: 'details, .ps-panneau, footer, .legal, #cgv, .temoignage, blockquote',
  },
  admin: {
    pasBouton: '.menu-points > button, nav a, nav button, summary, .onglets button, .pastille, th button, .lien',
    // Pages de référence de l'admin (parcours, dépenses, gestes, « Que faire si… », aide) : des notices, longues par nature.
    texteLibre: '.journal, pre, code, textarea, .aide-reponse, .courriel, iframe',
    longLibre: '[data-panneau="validation"], [data-panneau="aide"]',
    rangees: '.barre-liste, .tete, .actions, .tete-fiche, .tete-actions',
    // Outil de travail de Papote, surtout sur ordinateur : pastilles de filtre et petits boutons à la largeur de leur mot,
    // voulu. La mesure « largeurs » (3/12) vaut pour ce que voient les familles : l'appli et le site.
    largeursLibres: true,
  },
  famille: {
    // .picker : tuile « dessin au-dessus, mots en dessous » (comme .tile) ; .tablet-chip : pastille d'état sous le titre,
    // sur une autre ligne que « Inviter » (30/11).
    pasBouton: '.link, .icon-btn, .rg-ligne, .nav-item, .setting-modify, .tile, .picker, .tablet-chip, .nudge, .panel-close, .viewer-close, .video-play, .viewer-rond, .aide-pastille',
    texteLibre: '.faq details[open], .logs, #view-support .faq, .bubble, .notif, .dialog-legal, [contenteditable], .legal',
    // Haut de page de l'appli : le titre « Papote » (seul ou avec « Retour ») et le bandeau d'une page.
    entete: '.page-head, .join-top, .brand',
  },
};

// Dans la page : rend [{ type, sig, detail, r: { x, y, w, h } }].
function mesurer({ pasBouton, texteLibre, longLibre, textesLongs, rangees, largeursLibres, entete }) {
  // Gras : 3 lignes ou plus. À 2 lignes, ce sont surtout des titres de ligne qui passent à la ligne sur téléphone
  // (regardés un par un le 24/11) ; à 3, c'est un pavé.
  const GRAS_MIN = 3;
  const out = [];
  const L = innerWidth;
  const vis = (e) => {
    if (!e.checkVisibility || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })) return false;
    if (e.closest('[inert], [aria-hidden="true"]')) return false;
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.right <= 0 || r.left >= L) return false;
    for (let p = e; p && p !== document.documentElement; p = p.parentElement) { // fenêtre ou menu replié (clip, hauteur nulle)
      const s = getComputedStyle(p);
      if (/hidden|clip/.test(s.overflowY) && p.getBoundingClientRect().height < 2) return false;
      if (s.clipPath && s.clipPath !== 'none' && /inset\((100|9\d)%/.test(s.clipPath)) return false;
    }
    return true;
  };
  const nom = (e) => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.classList.length ? '.' + [...e.classList].slice(0, 3).join('.') : ''));
  const chemin = (e) => (e.id || !e.parentElement || e.parentElement === document.body ? nom(e) : nom(e.parentElement) + ' > ' + nom(e));
  const txt = (e, n = 60) => (e.innerText || e.textContent || e.value || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const rect = (e) => { const r = e.getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height }; };
  const union = (...es) => {
    const rs = es.map((e) => e.getBoundingClientRect());
    const x = Math.min(...rs.map((r) => r.left)); const y = Math.min(...rs.map((r) => r.top));
    return { x: x + scrollX, y: y + scrollY, w: Math.max(...rs.map((r) => r.right)) - x, h: Math.max(...rs.map((r) => r.bottom)) - y };
  };
  const chiffres = (t) => t.replace(/\d+/g, 'N');
  const fond = (s) => s.backgroundColor !== 'rgba(0, 0, 0, 0)' && !/, 0\)$/.test(s.backgroundColor) || s.backgroundImage !== 'none';
  const bord = (s) => parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderBottomWidth) > 0 && parseFloat(s.borderLeftWidth) > 0 && s.borderTopStyle !== 'none';
  // Nombre de lignes du texte porté directement par l'élément (rectangles réels du texte, pas la hauteur de la boîte).
  // sansGras : les mots en gras (le fait d'une alerte, la question d'une fenêtre) ne sont pas comptés : une
  // « explication » est ce qui reste à lire après le titre (30/11).
  const lignes = (e, profond = false, sansGras = false) => {
    const tops = [];
    const noeuds = [];
    if (profond) { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) noeuds.push(n); } else noeuds.push(...[...e.childNodes].filter((n) => n.nodeType === 3));
    for (const n of noeuds) {
      if (!n.textContent.trim()) continue;
      if (n.parentElement !== e && !vis(n.parentElement)) continue;
      if (sansGras && parseInt(getComputedStyle(n.parentElement).fontWeight, 10) >= 600) continue;
      const r = document.createRange(); r.selectNodeContents(n);
      for (const c of r.getClientRects()) if (c.width > 1 && c.height > 1) tops.push(c.top + c.height / 2);
    }
    tops.sort((a, b) => a - b);
    let n = 0; let dernier = -1e9;
    for (const t of tops) if (t - dernier > 6) { n++; dernier = t; }
    return n;
  };
  const vraiBouton = (b) => {
    if (!b.matches('button, a, input[type=submit], input[type=button], [role=button]') || !vis(b)) return false;
    if (pasBouton && b.matches(pasBouton)) return false;
    const s = getComputedStyle(b);
    if (!(fond(s) || bord(s))) return false;
    const r = b.getBoundingClientRect();
    if (r.height < 20 || (b.tagName === 'A' && s.display === 'inline')) return false;
    // Une tuile ou une ligne à toucher (titre + détail, chiffre + légende, image) n'est pas un bouton : elle a le droit
    // de tenir sur plusieurs lignes et de suivre la hauteur de son contenu.
    return !b.querySelector('br, small, p, div, h2, h3, h4, img, picture, dl, ul') && [...b.children].filter((c) => (c.textContent || '').trim()).length < 2;
  };
  const boutons = [...document.querySelectorAll('button, a, input[type=submit], input[type=button], [role=button]')].filter(vraiBouton);

  // 1. Boutons d'un même groupe : même parent, hauteurs différentes.
  for (const p of new Set(boutons.map((b) => b.parentElement))) {
    const bs = [...p.children].filter((b) => boutons.includes(b)); if (bs.length < 2) continue;
    const hs = bs.map((b) => Math.round(b.getBoundingClientRect().height * 2) / 2);
    if (Math.max(...hs) - Math.min(...hs) > 1) out.push({ type: 'boutons', sig: chemin(p) + '|' + bs.map((b) => chiffres(txt(b, 24))).join('|'), detail: bs.map((b, i) => `« ${txt(b, 30)} » ${hs[i]} px`).join(' ; '), r: union(...bs) });
  }

  // 1 quater. Même carte ou même fenêtre, parents différents (Tanguy 29/12 : « Choisir » et « Copier » de tailles
  // différentes, « ça arrive souvent ») : les boutons d'action (primary, secondary) d'une carte ont la même hauteur.
  const carteDe = (b) => b.closest('dialog, .card, .carte-a-faire, .feuille-saisie');
  const parCarte = new Map();
  for (const b of boutons) {
    if (!b.matches('.primary, .secondary') || b.matches('.small-btn, .link, .crayon')) continue;
    const c = carteDe(b); if (!c) continue;
    if (!parCarte.has(c)) parCarte.set(c, []);
    parCarte.get(c).push(b);
  }
  for (const [c, bs] of parCarte) {
    if (new Set(bs.map((b) => b.parentElement)).size < 2) continue; // même parent : contrôle 1
    const qs = bs.map((b) => b.getBoundingClientRect());
    const hs = qs.map((q) => Math.round(q.height));
    // Largeur : un bouton pleine largeur et, plus bas ou plus haut dans la même carte, un bouton à la largeur de son mot.
    const large = Math.max(...qs.map((q) => q.width));
    const etroits = bs.filter((b, i) => qs[i].width < large * 0.6 && !qs.some((q, j) => j !== i && Math.abs(q.top - qs[i].top) < 4));
    if (Math.max(...hs) - Math.min(...hs) <= 2 && !(large > 200 && etroits.length)) continue;
    out.push({ type: 'boutons', sig: chemin(c) + '|carte|' + bs.map((b) => chiffres(txt(b, 24))).join('|'), detail: `même carte : ${bs.map((b, i) => `« ${txt(b, 30)} » ${Math.round(qs[i].width)} × ${hs[i]} px`).join(' ; ')}`, r: union(...bs) });
  }

  // 1 ter. Boutons côte à côte (même parent, même ligne) de largeurs différentes (Tanguy, 3/12 : « les boutons ne font
  // pas la même taille »). Deux boutons voisins se partagent la ligne à parts égales ; un écart voulu s'accepte à la main.
  for (const p of largeursLibres ? [] : new Set(boutons.map((b) => b.parentElement))) {
    const bs = [...p.children].filter((b) => boutons.includes(b)).map((b) => ({ b, q: b.getBoundingClientRect() })).sort((x, y) => x.q.top - y.q.top);
    const ls = [];
    for (const c of bs) { const l = ls.find((x) => c.q.top < x.bas - 4); if (l) { l.c.push(c); l.bas = Math.max(l.bas, c.q.bottom); } else ls.push({ c: [c], bas: c.q.bottom }); }
    for (const l of ls) {
      if (l.c.length < 2) continue;
      const ws = l.c.map((c) => Math.round(c.q.width));
      if (Math.max(...ws) - Math.min(...ws) <= 2) continue;
      out.push({ type: 'largeurs', sig: chemin(p) + '|' + l.c.map((c) => chiffres(txt(c.b, 24))).join('|'), detail: l.c.map((c, i) => `« ${txt(c.b, 30)} » ${ws[i]} px de large`).join(' ; '), r: union(...l.c.map((c) => c.b)) });
    }
  }

  // 1 bis. Rangée d'outils au-dessus d'une liste (réglage « rangees ») : pastilles, boutons et champs de la même ligne,
  // même rangés dans des blocs différents (les pastilles « Toutes 14 » sont dans .filtres, « + Ajouter » dans un menu),
  // ont le même milieu (à 1 px) et la même hauteur (à 2 px). Le contrôle 1 ne regarde que les frères directs : la
  // pastille de 32 px à côté d'un bouton de 36 px lui avait échappé (Tanguy, 1/12).
  for (const r of rangees ? document.querySelectorAll(rangees) : []) {
    if (!vis(r)) continue;
    const cs = [...r.querySelectorAll('button, a.primary, a.secondary, select, .liste-papote, input[type=search], input[type=text]')]
      .filter((b) => vis(b) && !b.closest('.menu-points-liste') && !b.classList.contains('liste-native') && b.getBoundingClientRect().height >= 20)
      .map((b) => ({ b, q: b.getBoundingClientRect() })).sort((x, y) => x.q.top - y.q.top);
    const lignes = [];
    for (const c of cs) {
      const l = lignes.find((x) => c.q.top < x.bas - 4);
      if (l) { l.c.push(c); l.bas = Math.max(l.bas, c.q.bottom); } else lignes.push({ c: [c], bas: c.q.bottom });
    }
    for (const l of lignes) {
      if (l.c.length < 2) continue;
      const mil = l.c.map((c) => c.q.top + c.q.height / 2); const hs = l.c.map((c) => c.q.height);
      const dm = Math.max(...mil) - Math.min(...mil); const dh = Math.max(...hs) - Math.min(...hs);
      if (dm <= 1 && dh <= 2) continue;
      out.push({ type: 'rangee', sig: chemin(r) + '|' + [...new Set(hs.map((x) => Math.round(x)))].join('/'),
        detail: `rangée pas alignée (milieux à ${Math.round(dm * 10) / 10} px, hauteurs ${[...new Set(hs.map((x) => Math.round(x)))].join(' et ')} px) : ${l.c.slice(0, 4).map((c) => `« ${txt(c.b, 18) || nom(c.b)} »`).join(', ')}`,
        r: union(...l.c.map((c) => c.b)) });
    }
  }

  // 6. Bouton sur deux lignes.
  for (const b of boutons) {
    const n = lignes(b, true);
    if (n >= 2) out.push({ type: 'deux-lignes', sig: chemin(b) + '|' + chiffres(txt(b, 40)), detail: `bouton sur ${n} lignes : « ${txt(b)} »`, r: rect(b) });
  }

  // 11. Bouton dont le mot est coupé ou touche le bord (petits écrans surtout) : le texte dépasse de la place qu'il a.
  for (const b of boutons) {
    if (getComputedStyle(b).textOverflow === 'ellipsis' || [...b.querySelectorAll('*')].some((x) => getComputedStyle(x).textOverflow === 'ellipsis')) continue; // nom long coupé à la fin : voulu
    if (b.scrollWidth > b.clientWidth + 1) out.push({ type: 'coupe', sig: chemin(b) + '|' + chiffres(txt(b, 40)), detail: `bouton trop étroit pour son mot (${b.scrollWidth} px dans ${b.clientWidth} px) : « ${txt(b)} »`, r: rect(b) });
  }

  // 2. Alignement. a) blocs empilés dans le même parent dont le bord gauche diffère de 2 à 10 px ;
  //    b) voisins d'une même ligne qui ne partagent ni le haut, ni le milieu, ni le bas (à 1,5 px près).
  const boite = (e) => { const s = getComputedStyle(e); return (fond(s) || bord(s)) && e.getBoundingClientRect().height >= 20; };
  for (const p of document.querySelectorAll('main, section, form, div, dialog, article, fieldset, ul, li, header, footer, td')) {
    if (!vis(p) || p.children.length < 2 || p.children.length > 40) continue;
    const sp = getComputedStyle(p);
    const enfants = [...p.children].filter((e) => vis(e) && !['BR', 'SCRIPT', 'STYLE'].includes(e.tagName) && !/absolute|fixed/.test(getComputedStyle(e).position));
    if (enfants.length < 2) continue;
    const rs = enfants.map((e) => e.getBoundingClientRect());
    // a) empilés
    const centre = /center/.test(sp.textAlign) || /center/.test(sp.alignItems) || /center/.test(sp.justifyItems);
    if (!centre && !/grid|inline/.test(sp.display)) {
      for (let i = 0; i + 1 < enfants.length; i++) {
        const a = rs[i]; const b = rs[i + 1];
        if (b.top < a.bottom - 2) continue; // côte à côte
        const d = Math.abs(a.left - b.left);
        if (d < 2 || d > 10) continue;
        if (Math.abs((a.left + a.right) - (b.left + b.right)) < 2) continue; // centrés l'un sous l'autre
        const sa = getComputedStyle(enfants[i]); const sb = getComputedStyle(enfants[i + 1]);
        if (/inline/.test(sa.display) || /inline/.test(sb.display)) continue;
        if (!(boite(enfants[i]) && boite(enfants[i + 1]))) continue; // un texte en retrait dans une carte n'est pas un défaut
        out.push({ type: 'alignement', sig: 'gauche|' + chemin(enfants[i]) + '>' + nom(enfants[i + 1]), detail: `bords gauches décalés de ${Math.round(d * 10) / 10} px : « ${txt(enfants[i], 30)} » puis « ${txt(enfants[i + 1], 30)} »`, r: union(enfants[i], enfants[i + 1]) });
      }
    }
    // b) même ligne : seulement entre boîtes visibles (boutons, champs, pastilles), là où l'œil voit le décalage
    const estBoite = (e) => boutons.includes(e) || e.matches('input:not([type=checkbox]):not([type=radio]), select, textarea') || (boite(e) && e.getBoundingClientRect().height < 80);
    for (let i = 0; i + 1 < enfants.length; i++) {
      const a = rs[i]; const b = rs[i + 1];
      const recouvre = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (recouvre < Math.min(a.height, b.height) * 0.5 || b.left < a.right - 2) continue;
      if (!estBoite(enfants[i]) || !estBoite(enfants[i + 1])) continue;
      const haut = Math.abs(a.top - b.top); const bas = Math.abs(a.bottom - b.bottom); const milieu = Math.abs((a.top + a.bottom) - (b.top + b.bottom)) / 2;
      if (Math.min(haut, bas, milieu) <= 1.5) continue;
      out.push({ type: 'alignement', sig: 'ligne|' + chemin(enfants[i]) + '>' + nom(enfants[i + 1]), detail: `même ligne mais décalés (haut ${Math.round(haut)} px, milieu ${Math.round(milieu)} px, bas ${Math.round(bas)} px) : « ${txt(enfants[i], 30)} » et « ${txt(enfants[i + 1], 30)} »`, r: union(enfants[i], enfants[i + 1]) });
    }
  }

  // 3. Blocs collés : une boîte (bouton, champ, carte arrondie) et son voisin du dessous à moins de 4 px.
  const carte = (e) => { const s = getComputedStyle(e); return (fond(s) || bord(s)) && parseFloat(s.borderTopLeftRadius) >= 4 && e.getBoundingClientRect().height >= 24; };
  const estBloc = (e) => boutons.includes(e) || e.matches('input:not([type=checkbox]):not([type=radio]):not([type=hidden]), select, textarea') || carte(e);
  for (const e of document.querySelectorAll('body *')) {
    if (!vis(e) || /absolute|fixed|sticky/.test(getComputedStyle(e).position)) continue;
    let s = e.nextElementSibling; while (s && (!vis(s) || /absolute|fixed/.test(getComputedStyle(s).position))) s = s.nextElementSibling;
    if (!s) continue;
    const be = estBloc(e); const bs = estBloc(s);
    if (!be && !bs) continue;
    const autre = be ? s : e;
    // Le voisin qui n'est pas une boîte doit être un texte : un conteneur (div, liste, formulaire) porte ses propres marges dedans.
    if (!(be && bs) && !autre.matches('p, h1, h2, h3, h4, label, span, small')) continue;
    if (!(be && bs) && !txt(autre)) continue;
    if (e.matches('label') && s.matches('input, select, textarea')) continue; // une étiquette posée sur son champ
    const a = e.getBoundingClientRect(); const b = s.getBoundingClientRect();
    if (b.top < a.bottom - 1 || b.top - a.bottom >= 4) continue; // côte à côte, ou assez d'air
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) < 8) continue; // pas l'un sous l'autre
    // Lignes d'une même liste (cartes à coins ronds collées exprès, séparées par un trait) : même classe, même forme.
    if (be && bs && e.className === s.className && e.tagName === s.tagName && !boutons.includes(e)) continue;
    out.push({ type: 'colles', sig: chemin(e) + '>' + nom(s), detail: `« ${txt(e, 34)} » puis « ${txt(s, 34)} » : ${Math.round((b.top - a.bottom) * 10) / 10} px d'écart`, r: union(e, s) });
  }

  // 4 et 5. Textes : gras sur plus d'une ligne (hors titres), explication de 4 lignes ou plus.
  const dejaVu = new Set();
  for (const e of document.querySelectorAll('p, span, strong, b, li, label, button, a, summary, div, td, dd, small, em')) {
    if (!vis(e) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 12)) continue;
    if (texteLibre && e.closest(texteLibre)) continue;
    const s = getComputedStyle(e);
    const gras = parseInt(s.fontWeight, 10) >= 600;
    if (gras) {
      // Deux ou trois mots en gras au fil d'une phrase, qui tombent à cheval sur deux lignes : pas un pavé en gras.
      if (/^inline/.test(s.display) && parseInt(getComputedStyle(e.parentElement).fontWeight, 10) < 600 && [...e.parentElement.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 3)) continue;
      if (e.closest('h1, h2, h3, h4, [role=heading]') || parseFloat(s.fontSize) >= 20 || boutons.includes(e) || e.closest('button, a') && boutons.includes(e.closest('button, a'))) continue;
      const n = lignes(e);
      if (n >= GRAS_MIN) out.push({ type: 'gras', sig: chemin(e) + '|' + chiffres(txt(e, 40)), detail: `${n} lignes en gras : « ${txt(e)}… »`, r: rect(e) });
    } else if (!textesLongs && e.matches('p, span, li, div, td, dd, small, label') && !(longLibre && e.closest(longLibre))) {
      const bloc = e.matches('span, small, em') && e.parentElement.matches('p, li, div, label, dd, td') ? e.parentElement : e;
      if (dejaVu.has(bloc)) continue;
      // Une ligne de liste ou une tuile faite de plusieurs morceaux (titre, détail, bouton) n'est pas une explication.
      if ([...bloc.children].some((c) => !/^inline/.test(getComputedStyle(c).display) && vis(c))) continue;
      const n = lignes(bloc, true, true);
      if (n >= 4) { dejaVu.add(bloc); out.push({ type: 'long', sig: chemin(bloc) + '|' + chiffres(txt(bloc, 40)), detail: `${n} lignes : « ${txt(bloc)}… »`, r: rect(bloc) }); }
    }
  }

  // 7. Doublons : la même phrase (20 signes ou plus) portée par deux éléments visibles du même écran, hors tableaux et listes.
  const phrases = new Map();
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const e = n.parentElement; const t = n.textContent.replace(/\s+/g, ' ').trim();
    if (t.length < 20 || !e || !vis(e) || e.closest('table, option, script, style, select, nav, footer, [role=listbox]')) continue;
    if (texteLibre && e.closest(texteLibre)) continue;
    if (!phrases.has(t)) phrases.set(t, []);
    phrases.get(t).push(e);
  }
  for (const [t, es] of phrases) {
    if (es.length < 2) continue;
    // Lignes sœurs d'une même liste (deux commandes avec la même mention) : pas un doublon de rédaction.
    const li = (e) => e.closest('li, tr, .ligne, .carte, .card, article');
    if (li(es[0]) && li(es[1]) && li(es[0]) !== li(es[1]) && li(es[0]).parentElement === li(es[1]).parentElement) continue;
    // Une fenêtre de confirmation redit la donnée de la ligne qu'on vient de toucher (l'adresse invitée, 30/11) : la page
    // derrière est voilée, ce n'est pas un doublon de rédaction.
    const fen = (e) => e.closest('dialog, [role=dialog], [role=alertdialog]');
    if (es.length === 2 && !!fen(es[0]) !== !!fen(es[1])) continue;
    out.push({ type: 'doublon', sig: chiffres(t.slice(0, 60)), detail: `affiché ${es.length} fois : « ${t.slice(0, 70)} » (${chemin(es[0])} et ${chemin(es[1])})`, r: union(es[0], es[1]) });
  }
  // --- Ajouts du 27/11 (Tanguy : « comment une image complètement décalée n'a pas été repérée ? ») ---
  // Décentré : dans un bloc dont le texte est centré, un enfant seul sur sa ligne (icône, bouton, image) doit être au
  // milieu lui aussi. « text-align: center » ne centre pas l'enfant d'une colonne flex : c'était le défaut du guide.
  for (const e of document.querySelectorAll('body *')) {
    if (!vis(e) || e.children.length < 2 || e.closest('button, a, label, summary')) continue; // icône + texte d'un bouton : pas un bloc
    const se = getComputedStyle(e);
    if (se.textAlign !== 'center' || se.display === 'inline') continue;
    // Séparateur dessiné par ::before/::after dans le flux (« › » d'une frise d'étapes, 28/11) : il partage la ligne
    // avec l'enfant, qui n'est donc pas seul sur sa ligne.
    if (['::before', '::after'].some((p) => {
      const sp = getComputedStyle(e, p);
      return sp.content && sp.content !== 'none' && sp.content !== 'normal' && sp.display !== 'none' && !/absolute|fixed/.test(sp.position);
    })) continue;
    const re = e.getBoundingClientRect();
    const g = re.left + parseFloat(se.paddingLeft) + parseFloat(se.borderLeftWidth);
    const d = re.right - parseFloat(se.paddingRight) - parseFloat(se.borderRightWidth);
    const enfants = [...e.children].filter((c) => vis(c) && !/absolute|fixed/.test(getComputedStyle(c).position));
    for (const c of enfants) {
      const sc = getComputedStyle(c);
      if (sc.display === 'inline' || sc.textAlign !== 'center') continue;
      const rc = c.getBoundingClientRect();
      if (rc.width > (d - g) * 0.9 || rc.height < 8) continue;
      if (enfants.some((o) => o !== c && o.getBoundingClientRect().top < rc.bottom - 1 && o.getBoundingClientRect().bottom > rc.top + 1)) continue; // pas seul sur sa ligne
      const ecart = (rc.left - g) - (d - rc.right);
      if (Math.abs(ecart) > 6) out.push({ type: 'decentre', sig: chemin(c), detail: `dans un bloc centré, « ${txt(c, 30) || nom(c)} » est décalé de ${Math.round(Math.abs(ecart) / 2)} px vers la ${ecart < 0 ? 'gauche' : 'droite'}`, r: rect(c) });
    }
  }
  // Bouton seul dans une rangée prévue pour deux (l'autre est caché) : il reste collé d'un côté.
  for (const e of document.querySelectorAll('body *')) {
    if (!vis(e)) continue;
    const se = getComputedStyle(e);
    if (se.display !== 'grid' || se.gridTemplateColumns.trim().split(/\s+/).length !== 2) continue;
    const boutons = [...e.children].filter((c) => getComputedStyle(c).display !== 'none' && c.matches('button, a.primary, a.secondary'));
    const vus = boutons.filter((c) => vis(c));
    if (boutons.length === e.children.length && vus.length === 1 && vus[0].getBoundingClientRect().width < e.getBoundingClientRect().width * 0.7) {
      out.push({ type: 'bouton-seul', sig: chemin(vus[0]), detail: `« ${txt(vus[0], 30)} » est seul d'un côté d'une rangée à deux boutons`, r: rect(vus[0]) });
    }
  }
  // --- Ajout du 5/12 (Tanguy : la case « Recevoir les nouvelles de Papote » plus basse que sa phrase) ---
  // Case à cocher ou rond visible (natif ou dessiné avec appearance: none) : son milieu doit tomber sur le milieu de la
  // PREMIÈRE ligne de sa phrase, à 2 px près. Une phrase sur une ligne : milieux alignés ; sur plusieurs lignes : la case
  // reste en face de la première (pas au milieu du pavé). Les mesures « alignement » et « colles » laissent les cases de
  // côté, et ne regardent que les bords des boîtes, jamais le texte : ce défaut leur échappait.
  for (const c of document.querySelectorAll('input[type=checkbox], input[type=radio]')) {
    if (!vis(c)) continue;
    const rc = c.getBoundingClientRect();
    if (rc.width < 8 || rc.height < 8) continue;
    const lab = c.closest('label') || (c.labels && c.labels[0]) || null;
    const zone = lab || c.parentElement;
    if (!zone) continue;
    // Premier morceau de texte visible de la phrase (hors la case elle-même), sa première ligne.
    let ligne = null; let noeud = null;
    const w = document.createTreeWalker(zone, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n && !ligne; n = w.nextNode()) {
      if (!n.textContent.trim() || c.contains(n) || !vis(n.parentElement)) continue;
      const r = document.createRange(); r.selectNodeContents(n);
      const q = [...r.getClientRects()].find((x) => x.width > 1 && x.height > 1);
      // Dans l'étiquette, sa première ligne ; sans étiquette, un texte à côté de la case, pas un titre au-dessus d'elle.
      if (q && (lab || (q.bottom > rc.top - 4 && q.top < rc.bottom + 40))) { ligne = q; noeud = n; }
    }
    if (!ligne) continue;
    const ecart = (rc.top + rc.height / 2) - (ligne.top + ligne.height / 2);
    if (Math.abs(ecart) <= 2) continue;
    // Interrupteur (plus large que haut, au bout d'une ligne de réglage : titre + détail) : centré sur tout le texte de
    // la ligne, comme dans les réglages du téléphone ; c'est voulu (une case carrée, elle, suit la première ligne).
    if (lab && rc.width > rc.height * 1.4) {
      const rs = [];
      const w2 = document.createTreeWalker(lab, NodeFilter.SHOW_TEXT);
      for (let n = w2.nextNode(); n; n = w2.nextNode()) {
        if (!n.textContent.trim() || c.contains(n) || !vis(n.parentElement)) continue;
        const r = document.createRange(); r.selectNodeContents(n);
        rs.push(...[...r.getClientRects()].filter((x) => x.width > 1 && x.height > 1));
      }
      const haut = Math.min(...rs.map((x) => x.top)); const bas = Math.max(...rs.map((x) => x.bottom));
      if (Math.abs((rc.top + rc.height / 2) - (haut + bas) / 2) <= 2) continue;
    }
    const nomCase = noeud.textContent.replace(/\s+/g, ' ').trim().slice(0, 50);
    out.push({ type: 'case', sig: chemin(c) + '|' + chiffres(nomCase),
      detail: `case mal alignée avec son texte : « ${nomCase} » (écart ${Math.round(Math.abs(ecart) * 10) / 10} px, case plus ${ecart > 0 ? 'basse' : 'haute'})`,
      r: union(c, lab || c) });
  }
  // --- Ajout du 5/12 (Tanguy, carte « Matériel » de l'admin : « Tablette » plus haut que « T-003 · Préparée › ») ---
  // Libellé et valeur côte à côte (dt / dd, th / td d'une ligne, .ligne-kv, .ll-quoi, réglage et sa valeur…) : la
  // première ligne du libellé et la première ligne de la valeur doivent être sur la même ligne de base, à 2 px près.
  // Les mesures « alignement » ne regardent que les bords des boîtes : deux boîtes alignées peuvent porter des textes
  // décalés (un lien-bouton avec un padding dans la valeur pousse son texte vers le bas).
  // Exemptions (pas de signalement) : libellé AU-DESSUS de sa valeur (mise en page empilée, téléphone surtout) ; textes
  // qui ne sont pas sur la même rangée (écart vertical plus grand que la ligne) ; tailles de police très différentes
  // centrées l'une sur l'autre (un gros montant et sa légende).
  {
    // Première ligne de texte visible d'un élément : son rectangle, sa ligne de base et l'élément qui la porte.
    const mesureur = document.createElement('canvas').getContext('2d');
    const premiere = (e) => {
      const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (!n.textContent.trim() || !vis(n.parentElement)) continue;
        // Texte pour lecteur d'écran (.sr-only : boîte de 1 px) : pas une ligne qu'on voit.
        let cache = false;
        // Pastille posée en absolu sur le coin d'un bouton (« 25 » sur ☰) : pas sa ligne non plus.
        for (let p = n.parentElement; p && p !== e.parentElement; p = p.parentElement) {
          const b = p.getBoundingClientRect();
          if (b.width <= 2 || b.height <= 2 || (p !== e && /absolute|fixed/.test(getComputedStyle(p).position))) { cache = true; break; }
        }
        if (cache) continue;
        const r = document.createRange(); r.selectNodeContents(n);
        const q = [...r.getClientRects()].find((x) => x.width > 1 && x.height > 1);
        if (!q) continue;
        // Le rectangle d'un texte couvre la hauteur de sa police (ascendante + descendante) : la ligne de base est à
        // l'ascendante sous son haut. La police réelle donne cette ascendante (canvas, même police calculée).
        const s = getComputedStyle(n.parentElement);
        mesureur.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
        const m = mesureur.measureText(n.textContent.trim().slice(0, 20));
        const asc = m.fontBoundingBoxAscent; const desc = m.fontBoundingBoxDescent;
        const base = asc + desc > 0 ? q.top + q.height * asc / (asc + desc) : q.bottom;
        return { q, base, taille: parseFloat(s.fontSize), el: n.parentElement };
      }
      return null;
    };
    const paires = [];
    // dt / dd : chaque dd avec le dt qui le précède (dans le dl, ou dans un div de regroupement).
    for (const dd of document.querySelectorAll('dd')) {
      let dt = dd.previousElementSibling;
      while (dt && dt.tagName !== 'DT') dt = dt.previousElementSibling;
      if (dt) paires.push([dt, dd]);
    }
    // Ligne de tableau avec un en-tête de ligne : th puis le premier td.
    for (const th of document.querySelectorAll('tr > th:first-child')) {
      const td = th.parentElement.querySelector(':scope > td');
      if (td && !th.closest('thead')) paires.push([th, td]);
    }
    // Lignes « libellé … valeur » faites de blocs : la valeur (classe *-val, *-value, *-valeur, .n d'une .ligne-kv…)
    // avec son frère précédent ; .ll-quoi (libellé d'une ligne de liste) avec son frère suivant.
    for (const v of document.querySelectorAll('.ligne-kv > .n, [class*="-val "], [class$="-val"], [class*="-value"], [class*="-valeur"], .valeur')) {
      const l = v.previousElementSibling;
      if (l && !l.matches('dt, th')) paires.push([l, v]);
    }
    for (const l of document.querySelectorAll('.ll-quoi')) if (l.nextElementSibling) paires.push([l, l.nextElementSibling]);
    const vues = new Set();
    for (const [lib, val] of paires) {
      if (vues.has(val) || !vis(lib) || !vis(val)) continue;
      vues.add(val);
      const a = premiere(lib); const b = premiere(val);
      if (!a || !b) continue;
      // Côte à côte : la valeur commence à droite du libellé (ou à gauche, écriture inversée), sur la même rangée.
      const cote = b.q.left >= a.q.right - 1 || b.q.right <= a.q.left + 1;
      const rangee = Math.abs((b.q.top + b.q.height / 2) - (a.q.top + a.q.height / 2)) < Math.max(a.q.height, b.q.height) * 0.9;
      if (!cote || !rangee) continue; // empilés (libellé au-dessus) ou rangées différentes : exempté
      const ecart = b.base - a.base;
      if (Math.abs(ecart) <= 2) continue;
      const milieux = (b.q.top + b.q.height / 2) - (a.q.top + a.q.height / 2);
      if (Math.abs(a.taille - b.taille) >= 4 && Math.abs(milieux) <= 2) continue; // gros montant centré sur sa légende
      const libTxt = txt(lib, 40);
      out.push({ type: 'libelle-valeur', sig: chemin(val) + '|' + chiffres(libTxt),
        detail: `libellé pas en face de sa valeur : « ${libTxt} » et « ${txt(val, 30)} » (lignes de base à ${Math.round(Math.abs(ecart) * 10) / 10} px, valeur plus ${ecart > 0 ? 'basse' : 'haute'})`,
        r: union(lib, val) });
    }

    // --- Ajout du 08/12 (Tanguy : « aucun champ n'est centré », libellé collé en haut à côté d'un champ centré, crayon
    // plus bas que le texte) ---
    // champ : ligne libellé / valeur en saisie (la valeur porte un champ) : milieu de la première ligne du libellé, milieu
    // du champ et milieu de chaque voisin du champ (unité, ✓, ✕), à 2 px près. Libellé au-dessus du champ : pas mesuré.
    // Crayon d'une ligne en lecture : milieu de son dessin en face du milieu de la première ligne de la valeur, à 2 px.
    {
      const milieu = (r) => r.top + r.height / 2;
      const px = (e) => Math.round(Math.abs(e) * 10) / 10;
      const faites = new Set();
      for (const [lib, val] of paires) {
        if (faites.has(val) || !vis(lib) || !vis(val)) continue;
        faites.add(val);
        const libTxt = txt(lib, 40);
        const champ = val.querySelector('input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]), select');
        if (champ && vis(champ)) {
          const a = premiere(lib);
          if (!a) continue;
          const rc = champ.getBoundingClientRect();
          if (rc.left < a.q.right - 1 || Math.abs(milieu(rc) - milieu(a.q)) > rc.height) continue; // empilé
          const e = milieu(a.q) - milieu(rc);
          if (Math.abs(e) > 2) {
            out.push({ type: 'champ', sig: chemin(val) + '|libelle|' + chiffres(libTxt),
              detail: `libellé pas au milieu de son champ : « ${libTxt} » (${px(e)} px plus ${e < 0 ? 'haut' : 'bas'})`, r: union(lib, val) });
          }
          for (const x of champ.parentElement.children) {
            if (x === champ || !vis(x)) continue;
            const ex = milieu(x.getBoundingClientRect()) - milieu(rc);
            if (Math.abs(ex) > 2) {
              out.push({ type: 'champ', sig: chemin(x) + '|' + chiffres(libTxt),
                detail: `« ${txt(x, 10) || x.getAttribute('aria-label') || x.tagName.toLowerCase()} » pas au milieu du champ « ${libTxt} » (${px(ex)} px)`, r: union(lib, val) });
            }
          }
          continue;
        }
        const crayon = val.querySelector('.crayon');
        if (!crayon || !vis(crayon)) continue;
        const b = premiere(val);
        if (!b || crayon.contains(b.el)) continue;
        const dessin = crayon.querySelector('svg') || crayon;
        const ec = milieu(dessin.getBoundingClientRect()) - milieu(b.q);
        if (Math.abs(ec) > 2) {
          out.push({ type: 'champ', sig: chemin(crayon) + '|crayon',
            detail: `crayon pas en face de la valeur : « ${libTxt} » (${px(ec)} px plus ${ec > 0 ? 'bas' : 'haut'})`, r: union(lib, val) });
        }
      }
    }

    // --- Ajout du 5/12 (Tanguy : « ✓ Couverture 4G vérifiée le … Revoir », le rond, la phrase et le bouton pas sur une
    // ligne) --- Rangée icône + texte + bouton ou lien, côte à côte : le milieu de l'icône (rond, image, dessin, ou
    // rond dessiné en ::before posé en absolu) et le milieu de la première ligne du bouton tombent sur le milieu de la
    // première ligne du texte, à 2 px près. Ne sont regardés que les enfants directs d'un même bloc (pas l'intérieur
    // d'un bouton).
    // Exemptions : texte sur plusieurs lignes et élément centré sur tout le pavé (titre + détail d'une ligne de liste,
    // chevron, interrupteur : comme les réglages du téléphone) ; élément passé à la ligne (sous le texte) ; icône de plus
    // de 32 px (une vignette, une photo, la tuile de 40 px d'une notification : elle porte tout le bloc titre + date,
    // calée sur son haut, pas une ligne).
    const ACTION = 'button, a[href], [role=button], input[type=submit], input[type=button]';
    const ICONE = 'svg, img, picture, .ico, [class*="-ico"], [class*="icone"], [class*="icon"]';
    const milieu = (q) => q.top + q.height / 2;
    for (const c of document.querySelectorAll('body *')) {
      if (c.matches(ACTION) || c.closest(ACTION) || !c.children.length && !c.matches('.alerte-couverture, .bandeau')) continue;
      if (/^(svg|SVG|P|H1|H2|H3|H4|LABEL|SELECT|TEXTAREA|SPAN|STRONG|B|EM|SMALL|DT|DD|TH|TD|OPTION)$/.test(c.tagName) || !vis(c)) continue;
      const items = []; // { genre: texte|action|icone, q (première ligne ou boîte), bloc (tout le pavé), el }
      for (const n of c.childNodes) {
        if (n.nodeType === 3) {
          if (!n.textContent.trim()) continue;
          const r = document.createRange(); r.selectNodeContents(n);
          const qs = [...r.getClientRects()].filter((x) => x.width > 1 && x.height > 1);
          if (qs.length) items.push({ genre: 'texte', q: qs[0], bloc: r.getBoundingClientRect(), el: c, nom: n.textContent.trim().slice(0, 40) });
          continue;
        }
        if (n.nodeType !== 1 || !vis(n)) continue;
        const s = getComputedStyle(n);
        if (s.position === 'absolute' || s.position === 'fixed') continue;
        const bq = n.getBoundingClientRect();
        if (n.matches(ACTION)) {
          const p = premiere(n); // un bouton sans mot (icône seule) : sa boîte
          items.push({ genre: 'action', q: p ? p.q : bq, bloc: bq, el: n, nom: txt(n, 30) || nom(n) });
        } else if (n.matches(ICONE) && !(n.textContent || '').trim()) {
          if (bq.height <= 32) items.push({ genre: 'icone', q: bq, bloc: bq, el: n, nom: nom(n) });
        } else {
          const p = premiere(n);
          if (p && !n.querySelector(ACTION)) items.push({ genre: 'texte', q: p.q, bloc: bq, el: n, nom: txt(n, 40) });
        }
      }
      // Rond dessiné en ::before posé en absolu (bandeaux de l'admin) : sa boîte se déduit de son style.
      const sb = getComputedStyle(c, '::before');
      if (sb.content && sb.content !== 'none' && sb.content !== 'normal' && sb.position === 'absolute' && /px$/.test(sb.width) && /px$/.test(sb.height) && /px$/.test(sb.top) && /px$/.test(sb.left)) {
        const rc = c.getBoundingClientRect(); const sc = getComputedStyle(c);
        const x = rc.left + parseFloat(sc.borderLeftWidth) + parseFloat(sb.left); const y = rc.top + parseFloat(sc.borderTopWidth) + parseFloat(sb.top);
        const w = parseFloat(sb.width); const hh = parseFloat(sb.height);
        if (w >= 8 && hh >= 8 && hh <= 32 && sb.transform === 'none') items.push({ genre: 'icone', q: { top: y, height: hh, left: x, right: x + w, bottom: y + hh }, bloc: null, el: c, nom: 'rond ' + sb.content.replace(/"/g, '') });
      }
      const textes = items.filter((i) => i.genre === 'texte');
      if (textes.length !== 1 || items.length < 2 || !items.some((i) => i.genre !== 'texte')) continue;
      const t = textes[0];
      const mt = milieu(t.q);
      const multi = t.bloc && t.bloc.height > t.q.height * 1.5;
      for (const i of items) {
        if (i === t) continue;
        // Côte à côte : pas l'un sous l'autre (élément passé à la ligne) ni par-dessus.
        if (!(i.q.left >= t.q.right - 1 || i.q.right <= t.q.left + 1)) continue;
        const ib = i.bloc || i.q;
        if (ib.top >= t.q.bottom || ib.bottom <= t.q.top) continue;
        const ecart = milieu(i.q) - mt;
        if (Math.abs(ecart) <= 2) continue;
        if (multi && Math.abs(milieu(i.q) - milieu(t.bloc)) <= 2) continue; // centré sur tout le pavé : voulu
        // L'inverse : une ligne entière qu'on touche, sur plusieurs lignes, et l'initiale de la personne centrée à côté (cloche).
        if (i.bloc && i.bloc.height > i.q.height * 1.5 && Math.abs(milieu(i.bloc) - mt) <= 2) continue;
        out.push({ type: 'rangee-texte', sig: chemin(c) + '|' + i.genre + '|' + chiffres(t.nom),
          detail: `${i.genre === 'icone' ? 'icône' : 'bouton'} « ${i.nom} » pas en face de la première ligne de « ${t.nom} » (milieux à ${Math.round(Math.abs(ecart) * 10) / 10} px, ${i.genre === 'icone' ? 'icône' : 'bouton'} plus ${ecart > 0 ? 'bas' : 'haut'})`,
          r: union(c) });
      }
    }
  }
  // Élément standard du téléphone (liste, date, heure) : sa fenêtre est dessinée par le téléphone, hors style Papote,
  // et aucune capture ne la montre. Interdit : passer par une liste Papote (web/js/listes.js).
  for (const e of document.querySelectorAll('select, input[type=date], input[type=time], input[type=datetime-local], input[type=month], input[type=week], input[type=color]')) {
    if (e.classList.contains('liste-native') || !vis(e)) continue; // déjà habillé par listes.js : invisible, un bouton Papote à sa place
    out.push({ type: 'natif', sig: chemin(e), detail: `élément standard du téléphone : ${e.tagName === 'SELECT' ? 'liste' : e.type} ${nom(e)}`, r: rect(e) });
  }
  // 13. Sous le haut de page (réglage « entete », 09/12) : le premier bloc (carte, bulle, bouton, champ) garde au moins
  // 12 px sous le titre. La mesure « colles » ne voyait rien au-dessus de 4 px : la carte de « Rejoindre une famille »
  // était à 0 px sous « Papote » et « Retour », celle des rappels à 4 px, sans que rien ne le dise (Tanguy, 09/12).
  const ENTETE_MIN = 12;
  for (const h of entete ? document.querySelectorAll(entete) : []) {
    if (!vis(h) || /absolute|fixed/.test(getComputedStyle(h).position) || (h.parentElement && h.parentElement.closest(entete))) continue;
    const a = h.getBoundingClientRect();
    if (a.top > 200) continue; // un titre plus bas dans la page n'est pas un haut de page
    const dessus = document.elementFromPoint(a.left + a.width / 2, a.top + a.height / 2);
    if (dessus && !h.contains(dessus) && !dessus.contains(h)) continue; // une fenêtre est ouverte par-dessus la page
    // Le premier bloc visible après l'en-tête, en descendant dans les conteneurs sans fond ni bord.
    let s = h.nextElementSibling;
    for (let tours = 0; s && tours < 40; tours++) {
      if (!vis(s) || /absolute|fixed|sticky/.test(getComputedStyle(s).position)) { s = s.nextElementSibling; continue; }
      if (estBloc(s) || !s.firstElementChild || s.matches('p, h1, h2, h3, h4, label')) break;
      s = s.firstElementChild;
    }
    if (!s || !estBloc(s)) continue;
    const b = s.getBoundingClientRect();
    const ecart = Math.round((b.top - a.bottom) * 10) / 10;
    if (ecart < -1 || ecart >= ENTETE_MIN) continue;
    out.push({ type: 'sous-entete', sig: chemin(h) + '>' + chemin(s), detail: `« ${txt(s, 34)} » à ${ecart} px sous le haut de page « ${txt(h, 24)} » (au moins ${ENTETE_MIN} px)`, r: union(h, s) });
  }

  // 14. Bouton dont le mot touche le bord (09/12) : moins de 5 px entre le texte et le bord du bouton, à gauche ou à
  // droite. « coupe » ne voit que le mot qui dépasse ; « Partager le lien » et « Répondre » tenaient au pixel près.
  for (const b of boutons) {
    const q = b.getBoundingClientRect();
    if (q.width < 30) continue;
    let g = 1e9; let d = -1e9;
    const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (!n.textContent.trim() || !vis(n.parentElement)) continue;
      // Nom long coupé par « … » (comme pour « coupe ») : on mesure la partie VISIBLE, rognée par le bloc qui cache la fin.
      let gv = -1e9; let dv = 1e9;
      for (let a = n.parentElement; a && a !== b; a = a.parentElement) {
        if (getComputedStyle(a).overflowX === 'visible') continue;
        const ra = a.getBoundingClientRect(); gv = Math.max(gv, ra.left); dv = Math.min(dv, ra.right);
      }
      const r = document.createRange(); r.selectNodeContents(n);
      for (const c of r.getClientRects()) if (c.width > 1 && c.height > 1) { g = Math.min(g, Math.max(c.left, gv)); d = Math.max(d, Math.min(c.right, dv)); }
    }
    if (d < g) continue;
    const marge = Math.round(Math.min(g - q.left, q.right - d) * 10) / 10;
    if (marge >= 5) continue;
    out.push({ type: 'touche-bord', sig: chemin(b) + '|' + chiffres(txt(b, 40)), detail: `le mot touche le bord du bouton (${marge} px) : « ${txt(b)} »`, r: rect(b) });
  }
  return out;
}

const PETITS = ['champ', 'boutons', 'largeurs', 'rangee', 'alignement', 'deux-lignes', 'coupe', 'decentre', 'bouton-seul', 'case', 'libelle-valeur', 'rangee-texte', 'outil', 'sous-entete', 'touche-bord'];

function taillesDe(partie, mod) {
  if (partie === 'admin') return [mod.TAILLES.tel, mod.TAILLES.pc];
  // Appli : l'écran courant (390 px), puis deux petits écrans (360 px : petit Android ; 320 px : le plus étroit en service).
  // Sur les petits écrans, seules les mesures de forme comptent (PETITS) : un texte y prend forcément plus de lignes.
  // (30/11) L'écran courant de l'appli est un téléphone : ses écarts étaient étiquetés « pc » faute de « mobile ».
  if (partie === 'famille') return [{ ...(mod.TAILLES ? mod.TAILLES[0] : { nom: 'telephone', width: 390, height: 780 }), mobile: true },
    { nom: 'petit-360', width: 360, height: 780, mobile: true, court: '360' }, { nom: 'petit-320', width: 320, height: 780, mobile: true, court: '320' }];
  return mod.TAILLES; // site : téléphone et ordinateur
}

async function balayer({ browser, base, partie, progression }) {
  const mod = require(`./${partie}`);
  const reg = REGLAGES[partie] || {};
  const dossier = path.join(__dirname, 'sortie', 'mesures');
  fs.mkdirSync(dossier, { recursive: true });
  const scenes = mod.SCENES.filter((s) => !s.avant);
  const travaux = [];
  // Scènes « windows » (admin) : ces écrans n'existent que sur un PC, jamais en taille de téléphone.
  scenes.forEach((scene, i) => { for (const taille of taillesDe(partie, mod)) if (!(scene.windows && taille.mobile)) travaux.push({ scene, taille, i }); });
  const total = travaux.length;
  const vus = new Map();
  const constats = [];
  let faits = 0;
  async function ouvrier() {
    for (let job = travaux.shift(); job; job = travaux.shift()) {
      const { scene, taille, i } = job;
      const court = taille.court || (taille.mobile ? 'tel' : 'pc');
      let o;
      try {
        o = partie === 'famille' ? await mod.ouvrir(browser, base, scene, taille, await videoDe(browser)) : await mod.ouvrir(browser, base, scene, taille);
      } catch (e) {
        constats.push({ type: 'outil', taille: court, sig: scene.titre, detail: 'écran impossible à ouvrir : ' + e.message.split('\n')[0], scene: scene.titre, ecrans: 1 });
        continue;
      }
      const { ctx, page } = o;
      try {
        // Fondus menés à leur fin : un bloc à moitié apparu ne se mesure pas.
        await page.evaluate(() => document.getAnimations().forEach((a) => { const t = a.effect && a.effect.getTiming(); if (t && t.iterations !== Infinity) { try { a.finish(); } catch (_) {} } })).catch(() => {});
        // Les textes de loi (CGV, mentions, confidentialité) sont longs par nature.
        const trouves = await page.evaluate(mesurer, { entete: reg.entete || '', pasBouton: reg.pasBouton || '', texteLibre: reg.texteLibre || '', longLibre: reg.longLibre || '', rangees: reg.rangees || '', largeursLibres: !!reg.largeursLibres, textesLongs: scene.groupe === 'Textes' });
        for (const d of trouves) {
          if (taille.court && !PETITS.includes(d.type)) continue;
          const cle = `${d.type}§${court}§${d.sig}`;
          if (vus.has(cle)) { vus.get(cle).ecrans++; continue; }
          const c = { type: d.type, taille: court, sig: d.sig, detail: d.detail, scene: `${i + 1}. ${scene.groupe || ''} / ${scene.titre}`, ecrans: 1, img: null };
          vus.set(cle, c); constats.push(c);
          const img = `${partie}-${court}-${d.type}-${constats.length}.png`;
          try {
            await page.evaluate((r) => { // cadre rouge autour de l'écart
              const m = document.createElement('div'); m.id = 'mesure-cadre';
              m.style.cssText = `position:absolute;z-index:2147483647;pointer-events:none;border:2px solid #e11d48;border-radius:4px;left:${r.x - 4}px;top:${r.y - 4}px;width:${r.w + 4}px;height:${r.h + 4}px;box-sizing:content-box`;
              document.documentElement.appendChild(m);
            }, d.r);
            const hPage = await page.evaluate(() => document.documentElement.scrollHeight);
            const marge = 70;
            const y = Math.max(0, Math.min(d.r.y - marge, hPage - 10));
            const h = Math.max(60, Math.min(d.r.h + marge * 2, 900, hPage - y));
            const fixe = await page.evaluate((r) => { const e = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.x - scrollX + r.w / 2)), Math.min(innerHeight - 1, Math.max(0, r.y - scrollY + r.h / 2))); for (let p = e; p; p = p.parentElement) if (/fixed/.test(getComputedStyle(p).position) || p.tagName === 'DIALOG') return true; return false; }, d.r);
            if (fixe) await page.screenshot({ path: path.join(dossier, img) });
            else await page.screenshot({ path: path.join(dossier, img), fullPage: true, clip: { x: 0, y, width: taille.width, height: h } });
            c.img = img;
          } catch (_) { /* capture facultative */ }
          await page.evaluate(() => { const m = document.getElementById('mesure-cadre'); if (m) m.remove(); }).catch(() => {});
        }
      } catch (e) {
        constats.push({ type: 'outil', taille: court, sig: scene.titre, detail: 'mesure en erreur : ' + e.message.split('\n')[0], scene: scene.titre, ecrans: 1 });
      } finally {
        await ctx.close();
      }
      progression(`${partie} : ${++faits}/${total} écrans mesurés`);
    }
  }
  await Promise.all([ouvrier(), ouvrier(), ouvrier(), ouvrier()]);
  // Un écart déjà présent sur l'écran courant n'est pas redit pour chaque petit écran.
  const grand = new Set(constats.filter((c) => !/^\d+$/.test(c.taille)).map((c) => `${c.type}§${c.sig}`));
  return { total, constats: constats.filter((c) => !/^\d+$/.test(c.taille) || !grand.has(`${c.type}§${c.sig}`)) };
}

let video;
function videoDe(browser) { video = video || require('./commun').fausseVideo(browser); return video; }

function acceptes() {
  const f = path.join(__dirname, 'mesures-acceptes.txt');
  if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
    .map((l) => l.split(' | ').map((x) => x.trim())).map(([partie, type, taille, sig]) => ({ partie, type, taille, sig }));
}

const TITRES = { 'sous-entete': 'Bloc trop près du haut de page (moins de 12 px)', 'touche-bord': 'Mot qui touche le bord de son bouton', boutons: 'Boutons d’un même groupe de hauteurs différentes', largeurs: 'Boutons côte à côte de largeurs différentes', rangee: 'Rangées de boutons et de pastilles pas alignées', alignement: 'Alignements', colles: 'Blocs collés sans espace', gras: 'Gras sur 3 lignes ou plus', long: 'Explications de 4 lignes ou plus', 'deux-lignes': 'Boutons sur deux lignes', coupe: 'Boutons trop étroits pour leur mot', doublon: 'Même phrase deux fois', decentre: 'Éléments décentrés', 'bouton-seul': 'Bouton seul d’un côté', natif: 'Éléments standard du téléphone', case: 'Cases mal alignées avec leur texte', 'libelle-valeur': 'Libellés pas en face de leur valeur', 'rangee-texte': 'Icône ou bouton pas en face de la première ligne du texte', champ: 'Libellé, champ, boutons ou crayon pas sur la même ligne', outil: 'Écran non mesuré' };

function rapport(parties, dossier) {
  const ok = acceptes();
  const lignes = [];
  let soucis = 0;
  for (const { nom, version, total, constats } of parties) {
    const accepte = (c) => ok.some((a) => a.partie === nom && a.type === c.type && (a.taille === '*' || a.taille === c.taille) && c.sig.startsWith(a.sig));
    const neufs = constats.filter((c) => !accepte(c));
    soucis += neufs.length;
    lignes.push(`${nom} (${version}) : ${total} écrans mesurés, ${neufs.length} écart(s) à regarder, ${constats.length - neufs.length} déjà accepté(s)`);
    // Tout type compté doit être affiché (28/11 : décentré, bouton seul et élément standard étaient comptés sans être listés).
    for (const type of [...new Set([...Object.keys(TITRES), ...neufs.map((c) => c.type)])]) {
      const l = neufs.filter((c) => c.type === type).sort((a, b) => a.scene.localeCompare(b.scene, 'fr', { numeric: true }));
      if (!l.length) continue;
      lignes.push(`  == ${TITRES[type] || type} : ${l.length}`);
      for (const c of l) lignes.push(`    [${c.taille}, ${c.ecrans} écran(s)] ${c.scene}\n        ${c.detail}${c.img ? `  (${c.img})` : ''}\n        signature : ${nom} | ${c.type} | ${c.taille} | ${c.sig}`);
    }
  }
  const texte = lignes.join('\n');
  const fichier = path.join(dossier, 'mesures.txt');
  fs.writeFileSync(fichier, `${texte}\n`);
  fs.writeFileSync(path.join(dossier, 'mesures.json'), JSON.stringify(parties.map(({ nom, constats }) => ({ nom, constats })), null, 1));
  return { fichier, texte, soucis };
}

module.exports = { balayer, rapport, mesurer, REGLAGES };
