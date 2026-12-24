/*
 * « Nouvelles d'aujourd'hui » (Loisirs, 24/12) : des thèmes, puis une nouvelle par écran. Suite de loisirs.js.
 * Les textes sont écrits chaque matin par le serveur (functions/nouvelles.js) et lus une fois par jour (Nouvelles.java) :
 * du texte seulement. Les dessins sont dans la tablette ; un dessin inconnu est remplacé par celui du thème.
 * Un thème sans nouvelle n'est pas montré. Celles d'hier s'appellent « Nouvelles d'hier », plus vieilles elles s'en vont.
 */
(function () {
  'use strict';

  var DESSINS = {
    region: '<circle cx="74" cy="24" r="11" fill="#fbbf24"/><path d="M4 80 34 34l20 28 14-18 28 36z" fill="#4d9b6a"/><path d="M4 80c22-14 60-14 92 0v10H4z" fill="#86c79b"/><path d="M36 62h20v20H36z" fill="#fff"/><path d="M32 63l14-12 14 12z" fill="#dc5a3c"/><path d="M43 70h6v12h-6z" fill="#8a4b2a"/><path d="M60 58h9v24h-9z" fill="#f6ead2"/><path d="M58 59l6.500-15L71 59z" fill="#5b6b8c"/>',
    oiseau: '<path d="M8 82c24-6 52-6 84-2" fill="none" stroke="#8a5a34" stroke-width="5" stroke-linecap="round"/><path d="M78 79c4-10 12-13 17-12-1 8-8 13-17 12z" fill="#4d9b6a"/><path d="M22 60 6 70l4-14 14-6z" fill="#3f78c4"/><ellipse cx="46" cy="52" rx="28" ry="24" fill="#f7cf46"/><path d="M20 50c4-22 34-26 44-10-8 18-26 24-44 10z" fill="#5b94dc"/><circle cx="66" cy="33" r="16" fill="#fff"/><path d="M51 28c4-15 26-15 30 0-9-5-20-5-30 0z" fill="#3f78c4"/><path d="M51 33h31" stroke="#22365c" stroke-width="4"/><circle cx="70" cy="33" r="3.200" fill="#22201d"/><path d="M81 35l11 4-12 4z" fill="#22365c"/><path d="M42 75v7M52 75v7" stroke="#22365c" stroke-width="3.500" stroke-linecap="round"/>',
    velo: '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="66" r="18" stroke="#22365c" stroke-width="5"/><circle cx="76" cy="66" r="18" stroke="#22365c" stroke-width="5"/><path d="M24 66 38 36h28L48 66zM38 36l10 30M66 36l10 30M34 30h10M66 36l-3-11h11" stroke="#e2542f" stroke-width="5.500"/></g><circle cx="48" cy="66" r="5" fill="#22365c"/>',
    theatre: '<path d="M12 22c14 7 28 7 42 0v24c0 18-10 28-21 32C22 74 12 64 12 46z" fill="#f7b733"/><path d="M22 42q5-6 10 0M38 42q4-6 9 0" fill="none" stroke="#5a3410" stroke-width="4" stroke-linecap="round"/><path d="M23 54q10 14 20 0z" fill="#5a3410"/><path d="M50 36c13 6 26 6 38 0v22c0 17-9 26-19 30-10-4-19-13-19-30z" fill="#8b5cf6"/><path d="M58 54h8M73 54h8" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M61 74q8-9 16 0" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>',
    pratique: '<path d="M18 16h64v72l-10-6-11 6-11-6-11 6-11-6-10 6z" fill="#fff" stroke="#0f766e" stroke-width="5" stroke-linejoin="round"/><path d="M32 34h36M32 48h36" stroke="#5eb5ad" stroke-width="5" stroke-linecap="round"/><path d="M34 64l7 7 14-14" fill="none" stroke="#0f766e" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>',
    jour: '<rect x="14" y="20" width="72" height="66" rx="10" fill="#fff" stroke="#be3455" stroke-width="5"/><path d="M14 30a10 10 0 0 1 10-10h52a10 10 0 0 1 10 10v12H14z" fill="#be3455"/><path d="M32 12v14M68 12v14" stroke="#7d1f36" stroke-width="6" stroke-linecap="round"/><text x="50" y="76" text-anchor="middle" font-family="Bricolage Grotesque" font-weight="800" font-size="32" fill="#22201d">#</text>',
    sapin: '<circle cx="70" cy="22" r="10" fill="#fbd35c"/><path d="M50 10 32 38h9L26 60h12L20 82h60L62 60h12L59 38h9z" fill="#3f8f5e"/><path d="M45 82h10v12H45z" fill="#7a4a26"/><g fill="#fbbf24"><circle cx="50" cy="30" r="3.4"/><circle cx="42" cy="48" r="3.4"/><circle cx="58" cy="52" r="3.4"/><circle cx="36" cy="72" r="3.4"/><circle cx="52" cy="70" r="3.4"/><circle cx="66" cy="74" r="3.4"/></g>',
    panda: '<circle cx="24" cy="24" r="13" fill="#22201d"/><circle cx="76" cy="24" r="13" fill="#22201d"/><circle cx="50" cy="52" r="37" fill="#fff" stroke="#22201d" stroke-width="3"/><ellipse cx="34" cy="48" rx="9" ry="12" fill="#22201d" transform="rotate(25 34 48)"/><ellipse cx="66" cy="48" rx="9" ry="12" fill="#22201d" transform="rotate(-25 66 48)"/><circle cx="36" cy="46" r="3.4" fill="#fff"/><circle cx="64" cy="46" r="3.4" fill="#fff"/><ellipse cx="50" cy="62" rx="6" ry="4" fill="#22201d"/><path d="M50 66v5q-7 6-12 1M50 71q7 6 12 1" fill="none" stroke="#22201d" stroke-width="3" stroke-linecap="round"/>',
    basket: '<circle cx="50" cy="50" r="38" fill="#ee7f2d" stroke="#5a2a0c" stroke-width="4"/><path d="M50 12v76M12 50h76M23 23q22 27 0 54M77 23q-22 27 0 54" fill="none" stroke="#5a2a0c" stroke-width="4"/>',
    cinema: '<rect x="14" y="40" width="72" height="46" rx="6" fill="#3b3357"/><path d="M12 24l70-14 4 16-70 14z" fill="#fff" stroke="#3b3357" stroke-width="4" stroke-linejoin="round"/><path d="M26 21l8 15M44 18l8 15M62 14l8 15" stroke="#3b3357" stroke-width="8"/><path d="M43 52l18 11-18 11z" fill="#fbbf24"/>',
    football: '<circle cx="50" cy="50" r="38" fill="#fff" stroke="#22201d" stroke-width="4"/><path d="M50 34l15 11-6 18H41l-6-18z" fill="#22201d"/><path d="M50 34V14M65 45l20-7M59 63l13 17M41 63 28 80M35 45l-20-7" stroke="#22201d" stroke-width="4" stroke-linecap="round"/><path d="M38 14h24l-12 9zM88 40v20l-9-9zM12 40v20l9-9zM68 83l-1-12 14 1zM32 83l1-12-14 1z" fill="#22201d"/>',
    rugby: '<g transform="rotate(-35 50 50)"><ellipse cx="50" cy="50" rx="42" ry="26" fill="#a8552b" stroke="#5a2a0c" stroke-width="4"/><path d="M24 30q9 20 0 40M76 30q-9 20 0 40" fill="none" stroke="#fff" stroke-width="5"/><path d="M34 50h32" stroke="#5a2a0c" stroke-width="3"/></g>',
    tennis: '<g transform="rotate(35 42 46)"><ellipse cx="42" cy="34" rx="22" ry="28" fill="#fff" stroke="#c2410c" stroke-width="6"/><path d="M32 12v44M42 7v54M52 12v44M21 24h42M20 34h44M21 44h42" stroke="#94a3b8" stroke-width="2"/><path d="M42 62v32" stroke="#7a4a26" stroke-width="9" stroke-linecap="round"/></g><circle cx="78" cy="74" r="13" fill="#d9e84a" stroke="#8a9a14" stroke-width="3"/><path d="M68 67q9 6 6 19M88 67q-8 5-5 18" fill="none" stroke="#fff" stroke-width="3"/>',
    ski: '<path d="M2 84 40 26l20 28 12-16 26 46z" fill="#7fa8d6"/><path d="M40 26l13 18-8 6-6-5-7 6-6-3z" fill="#fff"/><path d="M72 38l10 18-8 3-5-4-6 3-3-4z" fill="#fff"/><path d="M2 84h96v10H2z" fill="#fff" stroke="#c9dcf0" stroke-width="2"/><path d="M26 90 58 62M38 92 70 64" stroke="#e2542f" stroke-width="5" stroke-linecap="round"/>',
    neige: '<g stroke="#4a8fd0" stroke-width="6" stroke-linecap="round" fill="none"><path d="M50 50V12M50 24l-9-8M50 24l9-8" transform="rotate(0 50 50)"/><path d="M50 50V12M50 24l-9-8M50 24l9-8" transform="rotate(60 50 50)"/><path d="M50 50V12M50 24l-9-8M50 24l9-8" transform="rotate(120 50 50)"/><path d="M50 50V12M50 24l-9-8M50 24l9-8" transform="rotate(180 50 50)"/><path d="M50 50V12M50 24l-9-8M50 24l9-8" transform="rotate(240 50 50)"/><path d="M50 50V12M50 24l-9-8M50 24l9-8" transform="rotate(300 50 50)"/></g>',
    soleil: '<circle cx="50" cy="50" r="21" fill="#fbbf24"/><path d="M50 8v13M50 79v13M8 50h13M79 50h13M20 20l9 9M71 71l9 9M20 80l9-9M71 29l9-9" stroke="#f59e0b" stroke-width="7" stroke-linecap="round"/>',
    fleur: '<path d="M50 56v38" stroke="#3f8f5e" stroke-width="6" stroke-linecap="round"/><path d="M50 82c4-14 16-18 26-16-2 12-12 19-26 16z" fill="#4d9b6a"/><g fill="#f28ba8"><ellipse cx="50" cy="19" rx="10" ry="14" transform="rotate(0 50 38)"/><ellipse cx="50" cy="19" rx="10" ry="14" transform="rotate(60 50 38)"/><ellipse cx="50" cy="19" rx="10" ry="14" transform="rotate(120 50 38)"/><ellipse cx="50" cy="19" rx="10" ry="14" transform="rotate(180 50 38)"/><ellipse cx="50" cy="19" rx="10" ry="14" transform="rotate(240 50 38)"/><ellipse cx="50" cy="19" rx="10" ry="14" transform="rotate(300 50 38)"/></g><circle cx="50" cy="38" r="10" fill="#fbbf24"/>',
    musique: '<path d="M36 74V22l44-10v52" fill="none" stroke="#6d28d9" stroke-width="7" stroke-linejoin="round"/><path d="M36 36l44-10" stroke="#6d28d9" stroke-width="7"/><ellipse cx="26" cy="75" rx="13" ry="10" fill="#6d28d9"/><ellipse cx="70" cy="65" rx="13" ry="10" fill="#6d28d9"/>',
    livre: '<path d="M50 28C38 18 22 18 10 22v56c12-4 28-4 40 6 12-10 28-10 40-6V22c-12-4-28-4-40 6z" fill="#fff" stroke="#6d28d9" stroke-width="5" stroke-linejoin="round"/><path d="M50 28v56" stroke="#6d28d9" stroke-width="4"/><path d="M20 36q11-2 20 3M20 49q11-2 20 3M80 36q-11-2-20 3M80 49q-11-2-20 3" fill="none" stroke="#c4b5fd" stroke-width="4" stroke-linecap="round"/>'
  };
  // identifiant, nom, dessin sans dessin choisi
  var THEMES = [
    ['region', 'Ma région', 'region'], ['nature', 'Nature', 'oiseau'], ['sport', 'Sport', 'velo'],
    ['culture', 'Culture', 'theatre'], ['pratique', 'Vie pratique', 'pratique'], ['jour', 'Ce jour-là', 'jour']
  ];
  var JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  var MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

  var C = null, retour = null, bas = null, arriver = null; // donnés par loisirs.js
  var rang = 0;    // nouvelle montrée, dans l'ordre des thèmes
  var lues = null; // la liste ouverte : celles du lendemain qui arrivent ne changent rien sous les yeux

  function cle(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function theme(id) { for (var i = 0; i < THEMES.length; i++) if (THEMES[i][0] === id) return THEMES[i]; return null; }
  function sur(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  // Ce qui peut être montré maintenant : { hier, liste } dans l'ordre des thèmes ; liste vide s'il n'y a rien.
  function aMontrer() {
    var d = C.nouvelles(), n = new Date(), out = { hier: false, liste: [] };
    if (!d || !d.liste) return out;
    var hier = cle(new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1));
    out.hier = d.date === hier;
    if (d.date !== cle(n) && !out.hier) return out;
    for (var t = 0; t < THEMES.length; t++) {
      if (out.hier && THEMES[t][0] === 'jour') continue; // « ce jour-là » ne vaut que le jour même
      for (var i = 0; i < d.liste.length; i++) {
        var x = d.liste[i];
        if (x && x.theme === THEMES[t][0] && x.titre && x.texte) out.liste.push(x);
      }
    }
    return out;
  }

  function dessin(nom, id) {
    var corps = (Object.prototype.hasOwnProperty.call(DESSINS, nom) && DESSINS[nom]) || DESSINS[theme(id)[2]];
    return '<svg viewBox="0 0 100 100" aria-hidden="true">' + corps.replace('#<', new Date().getDate() + '<') + '</svg>';
  }

  function themes() {
    var n = aMontrer();
    if (!n.liste.length) { C.montrer('loisirs'); return; }
    lues = n.liste;
    C.titre(n.hier ? 'Nouvelles d’hier' : 'Nouvelles d’aujourd’hui');
    var page = C.el('div', 'lz-themes'), nb = 0;
    for (var i = 0; i < lues.length; i++) {
      if (i && lues[i].theme === lues[i - 1].theme) continue;
      nb++;
      (function (i) {
        var t = theme(lues[i].theme);
        var b = C.el('button', 'jx-tuile lz-th-' + t[0], dessin('', t[0]) + '<span class="jx-nom">' + t[1] + '</span>');
        b.setAttribute('data-theme', t[0]);
        C.on(b, 'click', function () { rang = i; C.montrer('nouvelle'); });
        page.appendChild(b);
      })(i);
    }
    if (nb <= 3) page.className += ' peu';
    else if (nb === 4) page.className += ' quatre';
    C.corps(page);
    arriver(page, '.jx-tuile', 60);
    arriver(page, '.jx-tuile svg', 60, 200);
    bas([retour('Loisirs', function () { C.montrer('loisirs'); })]);
  }

  function dateEnClair(le) {
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(le || '');
    if (!m) return '';
    var d = new Date(+m[1], m[2] - 1, +m[3]);
    return JOURS[d.getDay()] + ' ' + (d.getDate() === 1 ? '1er' : d.getDate()) + ' ' + MOIS[d.getMonth()];
  }

  function article() {
    if (!lues || !lues[rang]) { C.montrer('nouvelles'); return; }
    var x = lues[rang], t = theme(x.theme);
    C.titre(t[1]);
    var page = C.el('div', 'lz-article');
    page.appendChild(C.el('div', 'lz-image lz-th-' + t[0], dessin(x.dessin, x.theme)));
    var tx = C.el('div', 'lz-texte');
    tx.appendChild(C.el('h2', x.titre.length > 40 ? 'long' : '', sur(x.titre)));
    tx.appendChild(C.el('p', x.texte.length > 165 ? 'long' : '', sur(x.texte)));
    // La source toujours, la date sauf pour « Ce jour-là » (son année est dans le titre).
    var quand = x.theme === 'jour' ? '' : dateEnClair(x.le);
    tx.appendChild(C.el('p', 'lz-source', quand + (quand && x.source ? ' · ' : '') + (x.source ? 'D’après ' + sur(x.source) : '')));
    page.appendChild(tx);
    C.corps(page);
    arriver(page, '.lz-image svg', 0);
    arriver(page, '.lz-texte > *', 90, 60);
    var boutons = [retour('Retour', function () { C.montrer('nouvelles'); })];
    // La suivante du thème, puis celles du thème d'après ; à la toute dernière, plus de bouton.
    if (rang + 1 < lues.length) boutons.push(C.bouton('Nouvelle suivante', 'plein lz-fort', function () { rang++; C.montrer('nouvelle'); }));
    bas(boutons);
  }

  window.PapoteNouvelles = {
    init: function (cadre, outils) { C = cadre; retour = outils.retour; bas = outils.bas; arriver = outils.arriver; },
    disponible: function () { return aMontrer().liste.length > 0; },
    ecrans: { nouvelles: themes, nouvelle: article },
    dessins: DESSINS // pour les essais
  };
})();
