/*
 * « Journal du jour » (Loisirs, Tanguy 24/12) : chaque jour, six petites histoires vraies, sur deux pages chacune.
 * Écrites et vérifiées à l'avance (deux sites par histoire), rangées par date dans loisirs-journal-textes.js : rien n'est
 * téléchargé. Un jour sans histoires : pas de tuile. Suite de loisirs.js.
 */
(function () {
  'use strict';

  var DESSINS = {
    region: '<circle cx="74" cy="24" r="11" fill="#fbbf24"/><path d="M4 80 34 34l20 28 14-18 28 36z" fill="#4d9b6a"/><path d="M4 80c22-14 60-14 92 0v10H4z" fill="#86c79b"/><path d="M36 62h20v20H36z" fill="#fff"/><path d="M32 63l14-12 14 12z" fill="#dc5a3c"/><path d="M43 70h6v12h-6z" fill="#8a4b2a"/><path d="M60 58h9v24h-9z" fill="#f6ead2"/><path d="M58 59l6.500-15L71 59z" fill="#5b6b8c"/>',
    oiseau: '<path d="M8 82c24-6 52-6 84-2" fill="none" stroke="#8a5a34" stroke-width="5" stroke-linecap="round"/><path d="M78 79c4-10 12-13 17-12-1 8-8 13-17 12z" fill="#4d9b6a"/><path d="M22 60 6 70l4-14 14-6z" fill="#3f78c4"/><ellipse cx="46" cy="52" rx="28" ry="24" fill="#f7cf46"/><path d="M20 50c4-22 34-26 44-10-8 18-26 24-44 10z" fill="#5b94dc"/><circle cx="66" cy="33" r="16" fill="#fff"/><path d="M51 28c4-15 26-15 30 0-9-5-20-5-30 0z" fill="#3f78c4"/><path d="M51 33h31" stroke="#22365c" stroke-width="4"/><circle cx="70" cy="33" r="3.200" fill="#22201d"/><path d="M81 35l11 4-12 4z" fill="#22365c"/><path d="M42 75v7M52 75v7" stroke="#22365c" stroke-width="3.500" stroke-linecap="round"/>',
    velo: '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="66" r="18" stroke="#22365c" stroke-width="5"/><circle cx="76" cy="66" r="18" stroke="#22365c" stroke-width="5"/><path d="M24 66 38 36h28L48 66zM38 36l10 30M66 36l10 30M34 30h10M66 36l-3-11h11" stroke="#e2542f" stroke-width="5.500"/></g><circle cx="48" cy="66" r="5" fill="#22365c"/>',
    theatre: '<path d="M12 22c14 7 28 7 42 0v24c0 18-10 28-21 32C22 74 12 64 12 46z" fill="#f7b733"/><path d="M22 42q5-6 10 0M38 42q4-6 9 0" fill="none" stroke="#5a3410" stroke-width="4" stroke-linecap="round"/><path d="M23 54q10 14 20 0z" fill="#5a3410"/><path d="M50 36c13 6 26 6 38 0v22c0 17-9 26-19 30-10-4-19-13-19-30z" fill="#8b5cf6"/><path d="M58 54h8M73 54h8" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M61 74q8-9 16 0" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>',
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
    livre: '<path d="M50 28C38 18 22 18 10 22v56c12-4 28-4 40 6 12-10 28-10 40-6V22c-12-4-28-4-40 6z" fill="#fff" stroke="#6d28d9" stroke-width="5" stroke-linejoin="round"/><path d="M50 28v56" stroke="#6d28d9" stroke-width="4"/><path d="M20 36q11-2 20 3M20 49q11-2 20 3M80 36q-11-2-20 3M80 49q-11-2-20 3" fill="none" stroke="#c4b5fd" stroke-width="4" stroke-linecap="round"/>',
    femme: '<path d="M28 44c0-20 9-30 22-30s22 10 22 30c0 12 3 18 7 23H21c4-5 7-11 7-23z" fill="#7a4a26"/><path d="M14 92c2-17 15-24 36-24s34 7 36 24z" fill="#d9487d"/><path d="M42 58h16v13q-8 8-16 0z" fill="#e9b48f"/><ellipse cx="50" cy="42" rx="15" ry="19" fill="#f6cba8"/><path d="M34 40c2-12 10-16 19-16 7 0 12 5 13 15-10-1-16-4-19-9-2 5-7 9-13 10z" fill="#7a4a26"/>',
    homme: '<path d="M14 92c2-18 15-25 36-25s34 7 36 25z" fill="#2f5fa8"/><path d="M42 57h16v13q-8 8-16 0z" fill="#e0a883"/><ellipse cx="50" cy="42" rx="16" ry="20" fill="#f1c39d"/><path d="M32 40c-2-17 7-26 19-26s20 8 17 26c-2-6-4-10-6-12-9 2-18 1-24-1-3 3-5 7-6 13z" fill="#4b3425"/><path d="M50 73l-8-5-5 11zM50 73l8-5 5 11z" fill="#fff"/>',
    radio: '<path d="M72 26V6" stroke="#4b5563" stroke-width="4" stroke-linecap="round"/><circle cx="72" cy="6" r="4" fill="#e2542f"/><rect x="8" y="26" width="84" height="58" rx="7" fill="#8a5a34" stroke="#4a2c12" stroke-width="4"/><circle cx="31" cy="55" r="16" fill="#f3dfbd" stroke="#4a2c12" stroke-width="3"/><path d="M22 48h18M20 55h22M22 62h18" stroke="#4a2c12" stroke-width="3" stroke-linecap="round"/><rect x="54" y="37" width="30" height="15" rx="3" fill="#fdf3d8" stroke="#4a2c12" stroke-width="3"/><path d="M72 40v9" stroke="#e2542f" stroke-width="3"/><circle cx="61" cy="68" r="6" fill="#f3dfbd" stroke="#4a2c12" stroke-width="3"/><circle cx="78" cy="68" r="6" fill="#f3dfbd" stroke="#4a2c12" stroke-width="3"/>',
    medaille: '<path d="M24 6h18l14 38H40zM76 6H58L44 44h16z" fill="#2f5fa8"/><path d="M24 6h7l14 38h-5zM76 6h-7L55 44h5z" fill="#e2542f"/><circle cx="50" cy="66" r="27" fill="#fbbf24" stroke="#b87908" stroke-width="4"/><path d="M36 58q-3 16 11 22M64 58q3 16-11 22" fill="none" stroke="#b87908" stroke-width="4" stroke-linecap="round"/><text x="50" y="74" text-anchor="middle" font-family="Bricolage Grotesque" font-weight="800" font-size="22" fill="#7a4a00">1</text>',
    bus: '<rect x="8" y="22" width="84" height="52" rx="9" fill="#f2b632" stroke="#7a4a00" stroke-width="3"/><path d="M8 58h84v7H8z" fill="#2f7d5b"/><path d="M16 31h14v18H16zM35 31h14v18H35zM54 31h14v18H54z" fill="#dff1fb" stroke="#7a4a00" stroke-width="2"/><path d="M74 31h12v36H74z" fill="#dff1fb" stroke="#7a4a00" stroke-width="2"/><circle cx="28" cy="75" r="10" fill="#22201d"/><circle cx="70" cy="75" r="10" fill="#22201d"/><circle cx="28" cy="75" r="4" fill="#cbd5e1"/><circle cx="70" cy="75" r="4" fill="#cbd5e1"/>',
    puce: '<rect x="6" y="22" width="88" height="56" rx="8" fill="#2f5fa8"/><rect x="16" y="38" width="22" height="18" rx="4" fill="#f4c542" stroke="#a87a06" stroke-width="2"/><path d="M16 47h7M31 47h7M27 38v5M27 51v5M23 43h8v8h-8z" fill="none" stroke="#a87a06" stroke-width="2"/><path d="M16 67h10M31 67h10M46 67h10M61 67h10" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="76" cy="36" r="7" fill="#fff" opacity=".85"/><circle cx="84" cy="36" r="7" fill="#fff" opacity=".5"/>',
    franc: '<circle cx="50" cy="50" r="40" fill="#cfd6de" stroke="#7b8794" stroke-width="4"/><circle cx="50" cy="50" r="32" fill="none" stroke="#7b8794" stroke-width="2"/><text x="50" y="59" text-anchor="middle" font-family="Bricolage Grotesque" font-weight="800" font-size="34" fill="#374151">1</text><text x="50" y="74" text-anchor="middle" font-family="Bricolage Grotesque" font-weight="800" font-size="11" fill="#374151">FRANC</text><path d="M35 30q15-9 30 0" fill="none" stroke="#7b8794" stroke-width="4" stroke-linecap="round"/>',
    gui: '<path d="M50 4v24" stroke="#c0392b" stroke-width="5"/><path d="M50 28 30 52M50 28l20 24M50 28v34" stroke="#5f8a3a" stroke-width="5" stroke-linecap="round"/><g fill="#7fb24e" stroke="#4d7a2c" stroke-width="2"><ellipse cx="18" cy="64" rx="8" ry="19" transform="rotate(35 18 64)"/><ellipse cx="34" cy="72" rx="8" ry="19" transform="rotate(-8 34 72)"/><ellipse cx="66" cy="72" rx="8" ry="19" transform="rotate(8 66 72)"/><ellipse cx="82" cy="64" rx="8" ry="19" transform="rotate(-35 82 64)"/><ellipse cx="50" cy="80" rx="8" ry="17"/></g><g fill="#fffdf2" stroke="#b9b38c" stroke-width="2"><circle cx="30" cy="51" r="6"/><circle cx="70" cy="51" r="6"/><circle cx="44" cy="60" r="6"/><circle cx="57" cy="60" r="6"/><circle cx="50" cy="49" r="6"/></g>',
    rose: '<path d="M50 50v44" stroke="#3f8f5e" stroke-width="6" stroke-linecap="round"/><path d="M50 78c-5-13-16-16-26-13 2 11 12 17 26 13zM50 70c5-13 16-16 26-13-2 11-12 17-26 13z" fill="#4d9b6a"/><path d="M24 26c4-3 10-4 14-1 3-9 9-14 12-15 3 1 9 6 12 15 4-3 10-2 14 1 0 20-10 32-26 32S24 46 24 26z" fill="#e6457a"/><path d="M38 25c2 9 6 14 12 17 6-3 10-8 12-17-5-3-19-3-24 0z" fill="#f48bab"/><path d="M50 42c-9 0-17-3-22-9M50 42c9 0 17-3 22-9" fill="none" stroke="#b52357" stroke-width="3" stroke-linecap="round"/>',
    palais: '<path d="M6 88h88v6H6z" fill="#86c79b"/><path d="M12 46h76v42H12z" fill="#e2c79b" stroke="#8a6a3c" stroke-width="3"/><path d="M8 46V30q9-16 18 0v16zM74 46V30q9-16 18 0v16z" fill="#d1ad75" stroke="#8a6a3c" stroke-width="3"/><path d="M36 46V24Q50 2 64 24v22z" fill="#eed9b2" stroke="#8a6a3c" stroke-width="3"/><path d="M41 88V68q9-14 18 0v20z" fill="#6b4c26"/><path d="M20 78V64q6-9 12 0v14zM68 78V64q6-9 12 0v14z" fill="#8a6a3c"/><path d="M45 38V28q5-8 10 0v10z" fill="#8a6a3c"/><circle cx="17" cy="38" r="3" fill="#8a6a3c"/><circle cx="83" cy="38" r="3" fill="#8a6a3c"/><path d="M12 54h76" stroke="#8a6a3c" stroke-width="3" stroke-dasharray="5 4"/>'
  };
  // identifiant, nom, dessin de la tuile
  var RUBRIQUES = [
    ['femme', 'Femme du jour', 'femme'], ['homme', 'Homme du jour', 'homme'], ['jour', 'Ce jour-là', 'jour'],
    ['nature', 'Nature', 'oiseau'], ['culture', 'Culture', 'theatre'], ['region', 'Nos régions', 'region']
  ];

  var C = null, retour = null, bas = null, arriver = null; // donnés par loisirs.js
  var lues = null; // les histoires du jour ouvertes : passer minuit ne change rien sous les yeux
  var jour = 0;    // quantième du journal ouvert (dessin du calendrier)
  var rang = 0, page = 0;

  function rubrique(id) { for (var i = 0; i < RUBRIQUES.length; i++) if (RUBRIQUES[i][0] === id) return RUBRIQUES[i]; return null; }

  // Les histoires d'aujourd'hui, dans l'ordre des rubriques : [{ id, dessin, pages: [[titre, texte], …] }]
  function duJour() {
    var d = new Date(), T = window.PapoteJournalTextes || {}, out = [];
    var h = T[('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2)] || {};
    for (var i = 0; i < RUBRIQUES.length; i++) {
      var x = h[RUBRIQUES[i][0]];
      if (x) out.push({ id: RUBRIQUES[i][0], dessin: x.dessin, pages: x.pages });
    }
    return out;
  }

  function dessin(nom) {
    return '<svg viewBox="0 0 100 100" aria-hidden="true">' + DESSINS[nom].replace('#<', jour + '<') + '</svg>';
  }

  // Espaces qui ne se coupent pas : « Un million », 10 000, Et vous ?
  function lie(t) { return t.replace(/« /g, '«\u00a0').replace(/ ([»?!:;])/g, '\u00a0$1').replace(/(\d) (\d{3})/g, '$1\u00a0$2'); }

  function journal() {
    lues = duJour();
    jour = new Date().getDate();
    if (!lues.length) { C.montrer('loisirs'); return; }
    C.titre('Journal du jour');
    var tout = C.el('div', 'lz-themes' + (lues.length <= 3 ? ' peu' : lues.length === 4 ? ' quatre' : ''));
    for (var i = 0; i < lues.length; i++) {
      (function (i) {
        var r = rubrique(lues[i].id);
        var b = C.el('button', 'jx-tuile lz-th-' + r[0], dessin(r[2]) + '<span class="jx-nom">' + r[1] + '</span>');
        b.setAttribute('data-rubrique', r[0]);
        C.on(b, 'click', function () { rang = i; page = 0; C.montrer('histoire'); });
        tout.appendChild(b);
      })(i);
    }
    C.corps(tout);
    arriver(tout, '.jx-tuile', 60);
    arriver(tout, '.jx-tuile svg', 60, 200);
    bas([retour('Loisirs', function () { C.montrer('loisirs'); })]);
  }

  function histoire() {
    if (!lues || !lues[rang]) { C.montrer('journal'); return; }
    var x = lues[rang], p = x.pages[page];
    C.titre(rubrique(x.id)[1]);
    var tout = C.el('div', 'lz-article');
    tout.appendChild(C.el('div', 'lz-image lz-th-' + x.id, dessin(x.dessin || rubrique(x.id)[2])));
    var tx = C.el('div', 'lz-texte');
    tx.appendChild(C.el('h2', p[0].length > 26 ? 'long' : '', lie(p[0])));
    tx.appendChild(C.el('p', '', lie(p[1])));
    tx.appendChild(C.el('p', 'lz-page-num', 'Page ' + (page + 1) + ' sur ' + x.pages.length));
    tout.appendChild(tx);
    C.corps(tout);
    if (!page) arriver(tout, '.lz-image svg', 0); // le dessin ne bouge plus quand on tourne la page
    arriver(tout, '.lz-texte > *', 90, 60);
    var boutons = [retour('Retour', function () { if (page) { page--; C.montrer('histoire'); } else C.montrer('journal'); })];
    if (page + 1 < x.pages.length) boutons.push(C.bouton('Lire la suite', 'plein lz-fort', function () { page++; C.montrer('histoire'); }));
    else if (rang + 1 < lues.length) boutons.push(C.bouton('Histoire suivante', 'plein lz-fort', function () { rang++; page = 0; C.montrer('histoire'); }));
    bas(boutons);
  }

  window.PapoteJournal = {
    init: function (cadre, outils) { C = cadre; retour = outils.retour; bas = outils.bas; arriver = outils.arriver; },
    disponible: function () { return duJour().length > 0; },
    ecrans: { journal: journal, histoire: histoire },
    rubriques: RUBRIQUES, dessins: DESSINS // pour les essais
  };
})();
