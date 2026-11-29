// Passe « fenêtres claires » (demande de Tanguy du 27/11/2026) : toute l'admin (ordinateur + téléphone) et l'appli,
// chaque page, chaque fenêtre et chaque menu, mesurés dans le navigateur au lieu d'être jugés à l'œil.
// Deux temps :
//   A. chaque écran de la galerie tel quel (et une 2e fois avec des noms très longs) ;
//   B. chaque bouton différent touché une fois (et les boutons qui apparaissent alors : menu ⋮ puis son action, fenêtre
//      puis sa confirmation, jusqu'à 3 touchers), pour ouvrir toutes les fenêtres, tous les menus et toutes les lignes
//      en cours de modification.
// Mesures :
//   fenetre-titre     fenêtre sans titre ni première ligne en gras
//   fenetre-gris      dans une fenêtre, explication grise de 2 lignes ou plus (page : 3 lignes ou plus = mur-gris)
//   fenetre-longue    fenêtre dont le texte fait 9 lignes ou plus
//   fenetre-deborde   fenêtre qui sort de l'écran, ou contenu plus large qu'elle
//   montants          montants l'un sous l'autre dont les bords droits ne sont pas alignés
//   menu-une-action   bouton ⋮ qui n'ouvre qu'une seule action
//   ligne-bande       ligne en cours de modification posée sur une bande de couleur
//   ligne-blanc       texte blanc dans une ligne en cours de modification
//   ligne-alignement  champ et boutons d'une ligne en cours de modification pas à la même hauteur
//   ligne-deborde     champ ou bouton qui sort de sa carte ou de l'écran
//   pastilles         rangée de pastilles ou d'onglets sur deux lignes, ou qui dépasse sans défiler
//   ajouter           bouton « + Ajouter » pas aligné à droite de sa liste, ou pas à la hauteur de son titre
//   case-directe      case ou interrupteur hors d'un formulaire qui a un bouton pour enregistrer
//   coupe             texte coupé sans « … », coupé au début, ou mot cassé au milieu
//   page-large        page plus large que l'écran
//   natif             élément standard du téléphone (liste, date, heure)
//   node fenetres.js <admin|famille> --src=<dossier du dépôt de l'appli> --out=<dossier> [--temps=A|B] [--filtre=mot]
'use strict';

const fs = require('fs');
const path = require('path');

// ------------------------------------------------------------------ dans la page
function installer() {
  if (window.__F) return;
  const L = () => innerWidth;
  const vis = (e) => {
    if (!e || !e.isConnected) return false;
    if (!e.checkVisibility || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })) return false;
    if (e.closest('[inert], [aria-hidden="true"]')) return false;
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    for (let p = e; p && p !== document.documentElement; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/hidden|clip/.test(s.overflowY) && p.getBoundingClientRect().height < 2) return false;
    }
    return true;
  };
  const nom = (e) => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.classList.length ? '.' + [...e.classList].slice(0, 3).join('.') : ''));
  const chemin = (e) => (e.id || !e.parentElement || e.parentElement === document.body ? nom(e) : nom(e.parentElement) + ' > ' + nom(e));
  const txt = (e, n = 70) => (e.innerText || e.textContent || e.value || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const chiffres = (t) => t.replace(/\d+/g, 'N');
  const rect = (e) => { const r = e.getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height }; };
  const union = (...es) => {
    const rs = es.map((e) => e.getBoundingClientRect());
    const x = Math.min(...rs.map((r) => r.left)); const y = Math.min(...rs.map((r) => r.top));
    return { x: x + scrollX, y: y + scrollY, w: Math.max(...rs.map((r) => r.right)) - x, h: Math.max(...rs.map((r) => r.bottom)) - y };
  };
  const rgb = (c) => { const m = String(c).match(/[\d.]+/g); if (!m) return null; const [r, g, b, a = 1] = m.map(Number); return { r, g, b, a }; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const opaque = (s) => { const c = rgb(s.backgroundColor); return (c && c.a > 0.5) ? c : null; };
  const fondDe = (e) => { for (let p = e; p; p = p.parentElement) { const c = opaque(getComputedStyle(p)); if (c) return c; } return { r: 255, g: 255, b: 255, a: 1 }; };
  // Gris : couleur peu saturée, nettement plus claire que le texte courant de la page.
  const estGris = (e) => {
    const c = rgb(getComputedStyle(e).color); if (!c) return false;
    const f = fondDe(e); if (lum(f) < 0.4) return false; // fond sombre : autre sujet
    const sat = Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);
    const l = lum(c);
    return sat < 60 && l > 0.09 && l < 0.6;
  };
  const estBlanc = (e) => { const c = rgb(getComputedStyle(e).color); return c && lum(c) > 0.85; };
  const lignes = (e, profond = true) => {
    const tops = []; const noeuds = [];
    if (profond) { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) noeuds.push(n); } else noeuds.push(...[...e.childNodes].filter((n) => n.nodeType === 3));
    for (const n of noeuds) {
      if (!n.textContent.trim()) continue;
      if (n.parentElement !== e && !vis(n.parentElement)) continue;
      if (n.parentElement.closest('select, option, datalist')) continue;
      const r = document.createRange(); r.selectNodeContents(n);
      for (const c of r.getClientRects()) if (c.width > 1 && c.height > 1) tops.push(c.top + c.height / 2);
    }
    tops.sort((a, b) => a - b);
    let n = 0; let dernier = -1e9;
    for (const t of tops) if (t - dernier > 6) { n++; dernier = t; }
    return n;
  };
  // Éléments qui portent eux-mêmes du texte.
  const porteurs = (racine) => {
    const out = new Set();
    const w = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) if (n.textContent.trim() && n.parentElement && vis(n.parentElement)) out.add(n.parentElement);
    return [...out];
  };
  const gras = (e) => Number(getComputedStyle(e).fontWeight) >= 600;
  const FENETRES = 'dialog[open], .dialog-back:not(.closing) .dialog, .sheet, [role=dialog], [aria-modal=true], .fenetre[open]';
  const fenetres = () => [...document.querySelectorAll(FENETRES)].filter((d) => vis(d) && !d.classList.contains('attente-papote') && ![...document.querySelectorAll(FENETRES)].some((o) => o !== d && o.contains(d) && vis(o)));
  const MONTANT = /^[−\-+]?\s?\d[\d\s  ]*(,\d{1,2})?\s?€(\s?\/\s?(mois|an))?(\s(HT|TTC))?$/;

  // ---- mesures communes à une zone (page ou fenêtre)
  function montants(racine, out, ou) {
    const els = porteurs(racine).filter((e) => MONTANT.test((e.innerText || '').replace(/\s+/g, ' ').trim()) && parseFloat(getComputedStyle(e).fontSize) < 20 && !e.closest('button, a.primary, a.secondary, .menu-points-liste, [role=listbox], input'));
    const groupes = new Map();
    for (const e of els) {
      const ligne = e.closest('tr, li, dd, .ligne, .choix-ligne, [class*="ligne"], [class*="row"]') || e.parentElement;
      const cle = ligne.tagName === 'TR' ? ligne.closest('table') : ligne.parentElement;
      if (!groupes.has(cle)) groupes.set(cle, []);
      groupes.get(cle).push(e);
    }
    for (const [cle, g] of groupes) {
      if (g.length < 2 || !cle) continue;
      // colonnes : montants qui se recouvrent en largeur
      const cols = [];
      for (const e of g) {
        const r = e.getBoundingClientRect();
        let col = cols.find((c) => c.some((o) => { const q = o.getBoundingClientRect(); return q.left < r.right && q.right > r.left && Math.abs(q.top - r.top) > 4; }));
        if (!col) { col = []; cols.push(col); }
        col.push(e);
      }
      for (const col of cols) {
        if (col.length < 2) continue;
        // cellule de tableau : c'est le bord du texte qui compte
        const droite = (e) => { const r = document.createRange(); r.selectNodeContents(e); const cs = [...r.getClientRects()].filter((c) => c.width > 1); return cs.length ? Math.max(...cs.map((c) => c.right)) : e.getBoundingClientRect().right; };
        const ds = col.map(droite);
        const ecart = Math.max(...ds) - Math.min(...ds);
        if (ecart > 1.5) out.push({ type: 'montants', sig: ou + chemin(col[0]), detail: `montants l'un sous l'autre, bords droits écartés de ${Math.round(ecart)} px : ${col.slice(0, 4).map((e) => `« ${txt(e, 16)} »`).join(', ')}`, r: union(...col) });
      }
    }
  }
  function coupes(racine, out, ou) {
    for (const e of porteurs(racine)) {
      if (e.closest('.sr-only, option, [role=listbox], .logs, pre, code, textarea, .journal')) continue;
      const s = getComputedStyle(e);
      const t = txt(e, 40); if (t.length < 3) continue;
      if (/break-all/.test(s.wordBreak) && lignes(e, false) >= 2) out.push({ type: 'coupe', sig: ou + 'casse|' + chemin(e), detail: `mots cassés n'importe où (word-break: break-all) : « ${t} »`, r: rect(e) });
      for (let p = e, i = 0; p && i < 3; p = p.parentElement, i++) {
        const sp = getComputedStyle(p);
        if (!/hidden|clip/.test(sp.overflowX) || sp.whiteSpace !== 'nowrap' && p !== e) continue;
        if (p.scrollWidth <= p.clientWidth + 1) continue;
        if (/auto|scroll/.test(sp.overflowX)) break;
        if (sp.whiteSpace !== 'nowrap') continue;
        if (sp.textOverflow !== 'ellipsis') out.push({ type: 'coupe', sig: ou + 'sans|' + chemin(p), detail: `texte coupé net, sans « … » : « ${txt(p, 40)} »`, r: rect(p) });
        else if (sp.direction === 'rtl') out.push({ type: 'coupe', sig: ou + 'debut|' + chemin(p), detail: `texte coupé au début au lieu de la fin : « ${txt(p, 40)} »`, r: rect(p) });
        break;
      }
      // « … » écrit au milieu du texte par le code (Marie…Dupont)
      if (/\p{L}…\p{L}/u.test(e.textContent) && e.children.length === 0) out.push({ type: 'coupe', sig: ou + 'milieu|' + chemin(e), detail: `« … » au milieu du texte : « ${t} »`, r: rect(e) });
    }
  }
  function gris(racine, out, ou, min, type) {
    for (const e of porteurs(racine)) {
      if (e.closest('button, a, label.case, .menu-points-liste, [role=listbox], table, pre, code, textarea, .journal, .logs, .legal, details.faq, .faq')) continue;
      if (!estGris(e)) continue;
      // le paragraphe entier s'il est gris, pas un mot dans une phrase noire
      const bloc = e.closest('p, li, dd, small, span, div') || e;
      if (bloc !== e && !estGris(bloc)) continue;
      const n = lignes(bloc, true);
      if (n >= min) out.push({ type, sig: ou + chemin(bloc) + '|' + chiffres(txt(bloc, 40)), detail: `texte gris sur ${n} lignes : « ${txt(bloc, 90)} »`, r: rect(bloc) });
    }
  }

  // Champs et boutons d'une même ligne : milieux à la même hauteur (2 px près).
  function rangs(racine, out, sig0) {
    const cs = [...racine.querySelectorAll('input:not([type=hidden]):not([type=file]):not([type=checkbox]):not([type=radio]):not(.liste-native), button.liste-papote, button.rond, button.primary, button.secondary, button.small-btn')].filter((c) => vis(c) && !c.closest('[role=listbox], .cal, .menu-points-liste'));
    const faits = new Set();
    for (const a of cs) {
      if (faits.has(a) || a.tagName === 'BUTTON' && !a.classList.contains('liste-papote')) continue;
      const ra = a.getBoundingClientRect();
      const rang = cs.filter((b) => { const q = b.getBoundingClientRect(); const rec = Math.min(q.bottom, ra.bottom) - Math.max(q.top, ra.top); return rec > Math.min(q.height, ra.height) * 0.5 && b.parentElement.closest('form, dl, .saisie-champ, .card, dialog, section, div') && Math.abs(q.left - ra.left) < 700; });
      rang.forEach((b) => faits.add(b));
      if (rang.length < 2) continue;
      const ms = rang.map((b) => { const q = b.getBoundingClientRect(); return (q.top + q.bottom) / 2; });
      const e = Math.max(...ms) - Math.min(...ms);
      if (e > 2) { const i = ms.indexOf(Math.max(...ms)); const j = ms.indexOf(Math.min(...ms)); const n = (b) => txt(b, 18) || b.getAttribute('aria-label') || b.placeholder || b.name || nom(b); out.push({ type: 'ligne-alignement', sig: sig0 + '|' + nom(rang[i]) + nom(rang[j]), detail: `sur la même ligne, « ${n(rang[i])} » est ${Math.round(e)} px plus bas que « ${n(rang[j])} »`, r: union(...rang) }); }
    }
  }

  // ---- A. écran entier
  function page() {
    const out = [];
    const racine = fenetres()[0] || document.body;
    // page plus large que l'écran
    const de = document.documentElement;
    if (de.scrollWidth > L() + 1) {
      const fautif = [...document.querySelectorAll('body *')].filter((e) => vis(e) && e.getBoundingClientRect().right > L() + 1 && !e.closest('.filtres, .onglets, [class*="defile"], table') && ![...e.children].some((c) => vis(c) && c.getBoundingClientRect().right > L() + 1)).slice(0, 1)[0];
      let defile = false; for (let p = fautif; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX)) defile = true;
      if (fautif && !defile) out.push({ type: 'page-large', sig: chemin(fautif), detail: `page plus large que l'écran (${de.scrollWidth} px pour ${L()}) à cause de « ${txt(fautif, 40) || nom(fautif)} »`, r: rect(fautif) });
    }
    // pastilles et onglets
    for (const p of document.querySelectorAll('.filtres, .onglets, nav.onglets-liens, .segmented, .seg, .chips, [class*="pastilles"], .days, .periodes')) {
      if (!vis(p)) continue;
      const es = [...p.children].filter(vis); if (es.length < 2) continue;
      const tops = [...new Set(es.map((e) => Math.round(e.getBoundingClientRect().top / 8)))];
      const s = getComputedStyle(p);
      if (tops.length > 1 && !/grid/.test(s.display)) out.push({ type: 'pastilles', sig: 'lignes|' + chemin(p), detail: `rangée sur ${tops.length} lignes : ${es.slice(0, 4).map((e) => `« ${txt(e, 14)} »`).join(' ')}…`, r: rect(p) });
      else if (p.scrollWidth > p.clientWidth + 1 && !/auto|scroll/.test(s.overflowX)) out.push({ type: 'pastilles', sig: 'fixe|' + chemin(p), detail: `rangée plus large que sa place (${p.scrollWidth} px pour ${p.clientWidth}) et qui ne défile pas`, r: rect(p) });
      for (const e of es) if (lignes(e, true) >= 2 && !e.querySelector('small, br')) out.push({ type: 'pastilles', sig: 'mot|' + chemin(p) + '|' + chiffres(txt(e, 20)), detail: `pastille sur deux lignes : « ${txt(e, 30)} »`, r: rect(e) });
    }
    // « + Ajouter »
    for (const b of document.querySelectorAll('button, a')) {
      if (!vis(b) || !/^\+\s?\S/.test(txt(b, 30)) || b.closest('.menu-points-liste')) continue;
      const tete = b.closest('.tete, .setting-head, .page-head, .list-title, header, .card-head, .titre-ligne') || b.parentElement.closest('div, section');
      if (!tete) continue;
      const carte = b.closest('.card, section, [data-panneau], .page-pad, main') || tete;
      const sc = getComputedStyle(carte);
      const droiteCarte = carte.getBoundingClientRect().right - parseFloat(sc.paddingRight) - parseFloat(sc.borderRightWidth);
      const r = b.getBoundingClientRect();
      const titre = [...tete.querySelectorAll('h1, h2, h3, h4, .list-title, strong')].filter((h) => vis(h) && !b.contains(h))[0];
      const pb = [];
      if (titre) {
        const q = titre.getBoundingClientRect();
        const memeLigne = q.top < r.bottom && q.bottom > r.top;
        if (memeLigne && Math.abs((q.top + q.bottom) / 2 - (r.top + r.bottom) / 2) > 3) pb.push(`décalé de ${Math.round(Math.abs((q.top + q.bottom) / 2 - (r.top + r.bottom) / 2))} px en hauteur par rapport au titre « ${txt(titre, 24)} »`);
        if (memeLigne && Math.abs(droiteCarte - r.right) > 2 && r.left > q.right) pb.push(`à ${Math.round(droiteCarte - r.right)} px du bord droit de la carte`);
      }
      if (pb.length) out.push({ type: 'ajouter', sig: chemin(b) + '|' + txt(b, 20), detail: `« ${txt(b, 30)} » ${pb.join(' ; ')}`, r: titre ? union(b, titre) : rect(b) });
    }
    // cases et interrupteurs hors formulaire à bouton
    for (const c of document.querySelectorAll('input[type=checkbox], [role=switch]')) {
      const zone = c.closest('label') || c;
      if (!vis(zone) && !vis(c)) continue;
      const cadre = c.closest('form, dialog, .dialog, .sheet, .setting, .fenetre, .card');
      const enregistre = cadre && [...cadre.querySelectorAll('button, input[type=submit]')].some((b) => vis(b) && (b.type === 'submit' && b.closest('form') || b.classList.contains('primary')) || vis(b) && /enregistr|valider|ajouter|créer|envoyer|continuer|terminer|confirmer|^ok$|c'est bon|suivant/i.test(txt(b, 40)));
      if (!enregistre) out.push({ type: 'case-directe', sig: chemin(c) + '|' + chiffres(txt(zone, 40)), detail: `case ou interrupteur sans bouton pour enregistrer à côté : « ${txt(zone, 60) || c.getAttribute('aria-label') || nom(c)} »`, r: rect(vis(zone) ? zone : c) });
    }
    // éléments standard
    for (const e of document.querySelectorAll('select, input[type=date], input[type=time], input[type=datetime-local], input[type=month], input[type=week], input[type=color]')) {
      if (e.classList.contains('liste-native') || !vis(e)) continue;
      out.push({ type: 'natif', sig: chemin(e), detail: `élément standard du téléphone : ${e.tagName === 'SELECT' ? 'liste' : e.type} ${nom(e)}`, r: rect(e) });
    }
    if (racine === document.body) { gris(document.body, out, '', 3, 'mur-gris'); }
    montants(racine, out, '');
    coupes(racine, out, '');
    return out;
  }

  // ---- B. ce qui vient d'apparaître après un toucher
  function avant() {
    window.__avant = { champs: new Set([...document.querySelectorAll('input, textarea, select, button.liste-papote')].filter(vis)), fenetres: new Set(fenetres()), fonds: new Map() };
    for (const e of document.querySelectorAll('body *')) { const c = getComputedStyle(e).backgroundColor; window.__avant.fonds.set(e, c); }
  }
  function apres() {
    const out = []; const zones = [];
    const A = window.__avant || { champs: new Set(), fenetres: new Set(), fonds: new Map() };
    // menus ⋮
    for (const m of document.querySelectorAll('.menu-points-liste:not([hidden]), [role=menu]')) {
      if (!vis(m)) continue;
      const items = [...m.querySelectorAll('button, a, [role=menuitem]')].filter(vis);
      const b = m.parentElement && m.parentElement.querySelector('.menu-points-bouton');
      const nomme = b && b.classList.contains('menu-points-nomme');
      zones.push({ genre: 'menu', titre: (b && (b.getAttribute('aria-label') || b.title)) || 'menu', texte: items.map((i) => txt(i, 40)).join(' | '), r: b ? union(b, m) : rect(m), fixe: true });
      if (items.length === 1 && !nomme) out.push({ type: 'menu-une-action', sig: chiffres(txt(items[0], 40)), detail: `le bouton ⋮ n'ouvre qu'une action : « ${txt(items[0], 50)} »`, r: b ? union(b, m) : rect(m) });
    }
    // fenêtres
    const fs2 = fenetres().filter((d) => !A.fenetres.has(d));
    for (const d of fs2) {
      const r = d.getBoundingClientRect();
      const ps = porteurs(d).filter((e) => !e.closest('button, a, .fermer, .panel-close, label, input, select, textarea, [role=listbox], option'));
      const titreEl = [...d.querySelectorAll('h1, h2, h3, h4, .dialog-title, .dialog-q, .choix-titre, .fenetre-tete, .sheet-head, [class*="titre"]')].filter(vis)[0];
      const premier = ps[0];
      const premierGras = premier && (gras(premier) || [...premier.children].some((c) => vis(c) && gras(c) && premier.textContent.trim().startsWith(c.textContent.trim().slice(0, 8))));
      const texteTotal = ps.map((e) => txt(e, 400)).join(' ');
      const sig = chiffres(txt(d, 60));
      zones.push({ genre: 'fenetre', titre: titreEl ? txt(titreEl, 80) : '', texte: txt(d, 400), r: rect(d), fixe: true });
      const tGras = titreEl || (premierGras ? ([...premier.children].find((c) => vis(c) && gras(c)) || premier) : null);
      if (tGras && lignes(tGras, true) >= 3) out.push({ type: 'fenetre-titre', sig: 'long|' + sig, detail: `titre en gras sur ${lignes(tGras, true)} lignes : « ${txt(tGras, 90)} »`, r: rect(tGras) });
      if (!titreEl && !premierGras && texteTotal.length > 0) out.push({ type: 'fenetre-titre', sig, detail: `fenêtre sans titre ni première ligne en gras : « ${txt(d, 90)} »`, r: rect(d) });
      if (r.left < -1 || r.right > L() + 1 || r.top < -1 || (r.bottom > innerHeight + 1 && !/auto|scroll/.test(getComputedStyle(d).overflowY) && ![...d.querySelectorAll('*')].some((x) => /auto|scroll/.test(getComputedStyle(x).overflowY) && x.scrollHeight > x.clientHeight))) out.push({ type: 'fenetre-deborde', sig: 'ecran|' + sig, detail: `la fenêtre sort de l'écran (${Math.round(r.left)},${Math.round(r.top)} → ${Math.round(r.right)},${Math.round(r.bottom)} dans ${L()}×${innerHeight})`, r: rect(d) });
      for (const x of [d, ...d.querySelectorAll('*')]) { if (!vis(x)) continue; const sx = getComputedStyle(x); if (x.scrollWidth > x.clientWidth + 2 && /auto|scroll/.test(sx.overflowX) && !x.matches('.filtres, .onglets, table, .table, pre, input, textarea')) { out.push({ type: 'fenetre-deborde', sig: 'large|' + sig + chemin(x), detail: `dans la fenêtre, « ${nom(x)} » défile sur le côté (${x.scrollWidth} px pour ${x.clientWidth})`, r: rect(x) }); break; } }
      for (const x of d.querySelectorAll('*')) { if (!vis(x) || x.closest('[role=listbox], .cal')) continue; const q = x.getBoundingClientRect(); if (q.width > 4 && (q.right > r.right + 1 || q.left < r.left - 1) && !/fixed|absolute/.test(getComputedStyle(x).position)) { let roule = false; for (let p = x.parentElement; p && p !== d.parentElement; p = p.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX)) roule = true; if (!roule) { out.push({ type: 'fenetre-deborde', sig: 'sort|' + sig + nom(x), detail: `« ${txt(x, 30) || nom(x)} » dépasse de la fenêtre de ${Math.round(Math.max(q.right - r.right, r.left - q.left))} px`, r: rect(x) }); break; } } }
      const corps = ps.filter((e) => !(titreEl && (titreEl === e || titreEl.contains(e))));
      const nLignes = corps.reduce((n, e) => n + lignes(e, false), 0);
      if (nLignes >= 9 && !d.querySelector('form, input, textarea, .choix-liste, ol, ul, table')) out.push({ type: 'fenetre-longue', sig, detail: `fenêtre de ${nLignes} lignes de texte : « ${txt(d, 70)} »`, r: rect(d) });
      gris(d, out, 'f|', 2, 'fenetre-gris');
      rangs(d, out, 'f|' + sig);
      montants(d, out, 'f|');
      coupes(d, out, 'f|');
      // boutons de la fenêtre : même hauteur
      const bs = [...d.querySelectorAll('.actions > button, .dialog-buttons > button, .fenetre-actions > button')].filter(vis);
      const hs = bs.map((b) => Math.round(b.getBoundingClientRect().height));
      const memeRang = bs.every((b) => Math.abs(b.getBoundingClientRect().top - bs[0].getBoundingClientRect().top) < 30);
      if (bs.length > 1 && memeRang && Math.max(...hs) - Math.min(...hs) > 1) out.push({ type: 'ligne-alignement', sig: 'fb|' + sig, detail: `boutons de la fenêtre de hauteurs différentes : ${bs.map((b, i) => `« ${txt(b, 18)} » ${hs[i]} px`).join(', ')}`, r: union(...bs) });
    }
    // ligne passée en modification (hors fenêtre)
    const neufs = [...document.querySelectorAll('input:not([type=hidden]):not([type=file]):not([type=range]):not(.liste-native), textarea, button.liste-papote')].filter((c) => vis(c) && !A.champs.has(c) && !fs2.some((d) => d.contains(c)) && !c.closest(FENETRES));
    if (neufs.length) {
      const champ = neufs[0];
      let zone = champ.parentElement;
      for (let i = 0; i < 4 && zone && ![...zone.querySelectorAll('button')].some((b) => vis(b) && !b.classList.contains('liste-papote') && !neufs.includes(b)); i++) zone = zone.parentElement;
      zone = zone || champ.parentElement;
      const carte = zone.closest('.card, section, dialog, .dialog, .sheet, .setting, [data-panneau], main, li, tr') || zone.parentElement || zone;
      const sig = chemin(zone) + '|' + (champ.getAttribute('aria-label') || champ.name || champ.id || nom(champ));
      zones.push({ genre: 'ligne', titre: champ.getAttribute('aria-label') || champ.name || champ.id || '', texte: txt(zone, 200), r: rect(carte === document.body ? zone : (carte.getBoundingClientRect().height > 420 ? zone : carte)), fixe: false, large: true });
      // bande de couleur : un ancêtre proche a pris un fond
      for (let p = champ.parentElement, i = 0; p && i < 6 && p !== carte.parentElement; p = p.parentElement, i++) {
        const c = opaque(getComputedStyle(p)); if (!c) continue;
        if (p.matches('.card, section, dialog, main, form, [data-panneau], .fenetre, .page, .sheet, .dialog, body, input, button, textarea, .liste-papote') || lum(c) > 0.985) continue;
        const old = A.fonds.get(p);
        const parent = p.parentElement ? fondDe(p.parentElement) : { r: 255, g: 255, b: 255 };
        const diff = Math.abs(c.r - parent.r) + Math.abs(c.g - parent.g) + Math.abs(c.b - parent.b);
        if (diff > 6 && (old === undefined || old !== getComputedStyle(p).backgroundColor)) { out.push({ type: 'ligne-bande', sig, detail: `ligne en modification sur une bande de couleur (${getComputedStyle(p).backgroundColor}) : ${nom(p)}`, r: rect(p) }); break; }
      }
      const voisin = zone.previousElementSibling && zone.previousElementSibling.classList.contains('en-saisie') ? zone.previousElementSibling : null;
      for (const z of [zone, voisin].filter(Boolean)) {
        const c = opaque(getComputedStyle(z)); const old = A.fonds.get(z);
        if (c && old !== undefined && old !== getComputedStyle(z).backgroundColor && lum(c) < 0.97) out.push({ type: 'ligne-bande', sig: sig + '|z', detail: `ligne en modification sur une bande de couleur (${getComputedStyle(z).backgroundColor}) : ${nom(z)}`, r: rect(z) });
        for (const e of porteurs(z)) if (!e.closest('button, a') && estBlanc(e) && lum(fondDe(e)) < 0.7) { out.push({ type: 'ligne-blanc', sig, detail: `texte blanc dans la ligne en modification : « ${txt(e, 40)} »`, r: rect(e) }); break; }
      }
      // champ et boutons à la même hauteur
      const ctrls = [...zone.querySelectorAll('input:not([type=hidden]):not([type=file]):not([type=checkbox]):not([type=radio]):not(.liste-native), button, textarea')].filter((c) => vis(c) && !c.closest('[role=listbox]'));
      const rc = champ.getBoundingClientRect();
      rangs(zone, out, sig);
      const rk = carte.getBoundingClientRect();
      for (const c of ctrls) {
        const q = c.getBoundingClientRect();
        let defile = false; for (let p = c.parentElement; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX)) { defile = true; break; }
        if (defile) continue;
        if (q.right > Math.min(L(), rk.right) + 1 || q.left < Math.max(0, rk.left) - 1) { out.push({ type: 'ligne-deborde', sig, detail: `« ${txt(c, 16) || c.getAttribute('aria-label') || nom(c)} » dépasse de ${Math.round(Math.max(q.right - Math.min(L(), rk.right), Math.max(0, rk.left) - q.left))} px`, r: union(c, zone) }); break; }
      }
      if (rc.width < 90 && champ.tagName === 'INPUT' && !/number|tel/.test(champ.type) && (champ.value || '').length > 8) out.push({ type: 'ligne-deborde', sig: sig + '|etroit', detail: `champ de ${Math.round(rc.width)} px seulement pour « ${champ.value.slice(0, 30)} »`, r: rect(champ) });
    }
    return { out, zones };
  }
  window.__F = { page, avant, apres, vis, txt };
}

// Boutons touchables, marqués data-fb=i ; rend leurs noms.
function lister() {
  const SEL = 'button, [role=button], input[type=submit], input[type=button], a.primary, a.secondary, a.btn, .setting-modify, summary';
  const noms = [];
  const vus = [...document.querySelectorAll(SEL)].filter((el) => {
    if (el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[hidden], [inert]')) return false;
    const st = getComputedStyle(el);
    if (st.visibility === 'hidden' || st.display === 'none' || Number(st.opacity) <= 0.05) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) return false;
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const b = el.getBoundingClientRect();
    const dessus = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, b.left + b.width / 2)), Math.min(innerHeight - 1, Math.max(0, b.top + b.height / 2)));
    return Boolean(dessus) && (dessus === el || el.contains(dessus) || dessus.contains(el));
  });
  window.scrollTo(0, 0);
  document.querySelectorAll('[data-fb]').forEach((e) => e.removeAttribute('data-fb'));
  vus.forEach((el, i) => {
    el.dataset.fb = String(i);
    const texte = (el.getAttribute('aria-label') || el.textContent || el.value || el.title || '').trim().replace(/\s+/g, ' ').replace(/\d+/g, 'N').slice(0, 50);
    noms.push(el.id ? `#${el.id}` : `${el.tagName.toLowerCase()}${el.classList.contains('menu-points-bouton') && !el.classList.contains('menu-points-nomme') ? '.pts' : ''} « ${texte} »`);
  });
  return noms;
}

// ------------------------------------------------------------------ hors de la page
const LONG = ' de la Très-Longue-Dénomination de Montmorency-Beaufort';
function allongerTout(d) {
  const CLES = /^(nom|name|displayName|titulaire|famille|libelle|destinataire|vendeur|fournisseur|prenom|label|titre|grandName|objet)$/;
  const vu = new Set();
  (function marche(o) {
    if (!o || typeof o !== 'object' || vu.has(o)) return; vu.add(o);
    for (const k of Object.keys(o)) {
      if (typeof o[k] === 'string' && CLES.test(k) && o[k].length > 1 && o[k].length < 60 && !/^https?:|@|^\d/.test(o[k])) o[k] += LONG;
      else marche(o[k]);
    }
  })(d);
  return d;
}

async function main() {
  const args = process.argv.slice(2);
  const partie = args.find((a) => !a.startsWith('--')) || 'admin';
  const opt = (n, d) => { const a = args.find((x) => x.startsWith(`--${n}=`)); return a ? a.split('=').slice(1).join('=') : d; };
  const src = opt('src'); const out = opt('out', path.join(__dirname, 'sortie', 'fenetres')); const temps = opt('temps', 'AB'); const filtre = opt('filtre', '');
  const { chromium } = require('playwright');
  const { servir, fausseVideo } = require('./commun');
  const mod = require(`./${partie}`);
  fs.mkdirSync(path.join(out, 'img'), { recursive: true });
  const { url: base, close } = await servir(path.join(src, 'web'));
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--lang=fr-FR'] });
  const video = partie === 'famille' ? await fausseVideo(browser) : null;
  const TEL = { nom: 'telephone', width: 390, height: 844, mobile: true };
  const tailles = partie === 'admin' ? [['pc', mod.TAILLES.pc], ['tel', mod.TAILLES.tel]] : [['tel', mod.TAILLES[0] ? { ...mod.TAILLES[0], mobile: true } : TEL]];
  const scenes = mod.SCENES.filter((s) => !s.avant && (!filtre || (s.groupe + ' ' + s.titre).toLowerCase().includes(filtre.toLowerCase())));
  const ouvrir = (scene, taille) => (partie === 'famille' ? mod.ouvrir(browser, base, scene, taille, video) : mod.ouvrir(browser, base, scene, taille));
  const constats = []; const vus = new Map(); const zones = [];
  let nImg = 0;
  const noter = async (page, d, court, scene, cheminB, variante) => {
    const cle = `${d.type}§${court}§${d.sig}`;
    if (vus.has(cle)) { vus.get(cle).ecrans++; return; }
    const c = { type: d.type, taille: court, sig: d.sig, detail: d.detail, scene: `${scene.groupe || ''} / ${scene.titre}`, chemin: cheminB || [], variante: variante || '', ecrans: 1, img: null };
    vus.set(cle, c); constats.push(c);
    try {
      const img = `${partie}-${court}-${d.type}-${++nImg}.png`;
      await page.evaluate((r) => { const m = document.createElement('div'); m.id = 'f-cadre'; m.style.cssText = `position:absolute;z-index:2147483647;pointer-events:none;border:2px solid #e11d48;border-radius:4px;left:${r.x - 4}px;top:${r.y - 4}px;width:${r.w + 4}px;height:${r.h + 4}px;box-sizing:content-box`; document.documentElement.appendChild(m); }, d.r);
      const vp = page.viewportSize();
      const haut = await page.evaluate(() => scrollY);
      const y = Math.max(0, Math.min(d.r.y - haut - 60, vp.height - 80));
      await page.screenshot({ path: path.join(out, 'img', img), clip: { x: 0, y, width: vp.width, height: Math.max(80, Math.min(d.r.h + 120, vp.height - y)) } }).catch(() => {});
      await page.evaluate(() => { const m = document.getElementById('f-cadre'); if (m) m.remove(); });
      c.img = img;
    } catch (_) { /* capture facultative */ }
  };
  const progres = (t) => process.stdout.write(`\r${t}          `);

  // ---- A
  if (temps.includes('A')) {
    const travaux = [];
    for (const scene of scenes) for (const [court, taille] of tailles) {
      if (partie === 'admin' && court === 'tel' && false) continue;
      travaux.push({ scene, court, taille, variante: '' });
      travaux.push({ scene: { ...scene, donnees: () => allongerTout(scene.donnees()) }, court, taille, variante: 'noms longs' });
    }
    const total = travaux.length; let faits = 0;
    const ouvrier = async () => {
      for (let j = travaux.shift(); j; j = travaux.shift()) {
        let o; try { o = await ouvrir(j.scene, j.taille); } catch (e) { progres(`A ${++faits}/${total}`); continue; }
        try {
          await o.page.evaluate(() => document.getAnimations().forEach((a) => { const t = a.effect && a.effect.getTiming(); if (t && t.iterations !== Infinity) { try { a.finish(); } catch (_) {} } })).catch(() => {});
          await o.page.evaluate(installer);
          let ds = await o.page.evaluate(() => window.__F.page());
          // avec les noms longs, seules les mesures de forme comptent
          if (j.variante) ds = ds.filter((d) => ['coupe', 'page-large', 'pastilles', 'ajouter', 'montants'].includes(d.type)).map((d) => ({ ...d, sig: d.sig.replace(/\|[^|]*$/, (m) => (d.type === 'coupe' ? '' : m)) }));
          for (const d of ds) await noter(o.page, d, j.court, j.scene, [], j.variante);
        } catch (e) { /* écran suivant */ } finally { await o.ctx.close(); }
        progres(`A ${++faits}/${total}`);
      }
    };
    await Promise.all([1, 2, 3, 4, 5].map(ouvrier));
  }

  // ---- B
  if (temps.includes('B')) {
    for (const [court, taille] of tailles) {
      const file = []; const connus = new Set();
      // boutons de départ de chaque écran
      const idx = scenes.map((s, i) => i); const listes = [];
      const lire = async () => { for (let i = idx.shift(); i !== undefined; i = idx.shift()) { try { const o = await ouvrir(scenes[i], taille); listes[i] = await o.page.evaluate(lister).catch(() => []); await o.ctx.close(); } catch (_) { listes[i] = []; } progres(`B ${court} lecture ${scenes.length - idx.length}/${scenes.length}`); } };
      await Promise.all([1, 2, 3, 4, 5].map(lire));
      scenes.forEach((s, i) => { for (const n of listes[i] || []) if (!connus.has(n)) { connus.add(n); file.push({ i, pas: [n] }); } });
      let faits = 0; let total = file.length;
      const essayer = async () => {
        for (let job = file.shift(); job; job = file.shift()) {
          const scene = scenes[job.i];
          let o; try { o = await ouvrir(scene, taille); } catch (_) { faits++; continue; }
          const { page, ctx } = o;
          page.on('dialog', (d) => d.dismiss().catch(() => {}));
          try {
            await page.evaluate(installer);
            let noms = await page.evaluate(lister);
            let ok = true;
            for (let k = 0; k < job.pas.length; k++) {
              const i = noms.indexOf(job.pas[k]); if (i < 0) { ok = false; break; }
              const loc = page.locator(`[data-fb="${i}"]`);
              await loc.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
              if (k === job.pas.length - 1) await page.evaluate(() => window.__F.avant());
              const url = page.url();
              await loc.click({ timeout: 2000, noWaitAfter: true });
              await page.waitForTimeout(650);
              if (page.url().split('#')[0] !== url.split('#')[0]) { ok = false; break; }
              await page.evaluate(installer).catch(() => {});
              if (k < job.pas.length - 1) noms = await page.evaluate(lister);
            }
            if (ok) {
              await page.evaluate(() => document.getAnimations().forEach((a) => { const t = a.effect && a.effect.getTiming(); if (t && t.iterations !== Infinity) { try { a.finish(); } catch (_) {} } })).catch(() => {});
              const res = await page.evaluate(() => window.__F.apres());
              for (const d of res.out) await noter(page, d, court, scene, job.pas);
              for (const z of res.zones) {
                const cle = `${z.genre}§${court}§${z.titre}§${z.texte.replace(/\d+/g, 'N').slice(0, 120)}`;
                if (vus.has('Z' + cle)) continue; vus.set('Z' + cle, 1);
                const img = `${partie}-${court}-${z.genre}-${++nImg}.png`;
                const vp = page.viewportSize(); const haut = await page.evaluate(() => scrollY);
                const m = z.genre === 'ligne' ? 14 : 24;
                const x = z.large ? 0 : Math.max(0, z.r.x - m); const y = Math.max(0, z.r.y - haut - m);
                const w = z.large ? vp.width : Math.min(vp.width - x, z.r.w + 2 * m); const h2 = Math.min(vp.height - y, z.r.h + 2 * m);
                if (w > 10 && h2 > 10) await page.screenshot({ path: path.join(out, 'img', img), clip: { x, y, width: w, height: h2 } }).catch(() => {});
                zones.push({ ...z, taille: court, scene: `${scene.groupe || ''} / ${scene.titre}`, chemin: job.pas, img });
              }
              // ce qui vient d'apparaître se touche à son tour (menu → action → confirmation)
              if (job.pas.length < 3 && (res.zones.some((z) => z.genre !== 'ligne'))) {
                const suite = await page.evaluate(lister);
                for (const n of suite) if (!connus.has(n) && !/fermer|annuler|✕|retour/i.test(n)) { connus.add(n); file.push({ i: job.i, pas: [...job.pas, n] }); total++; }
              }
            }
          } catch (e) { /* bouton suivant */ } finally { await ctx.close().catch(() => {}); }
          progres(`B ${court} ${++faits}/${total}`);
        }
      };
      await Promise.all([1, 2, 3, 4, 5, 6].map(essayer));
    }
  }
  await browser.close(); close();
  // Écarts gardés exprès (fenetres-acceptes.js) : comptés à part, jamais cachés.
  const ACCEPTES = require('./fenetres-acceptes.js').filter((a) => a.partie === partie);
  const acceptes = [];
  for (let i = constats.length - 1; i >= 0; i--) {
    const c = constats[i];
    const a = ACCEPTES.find((x) => x.type === c.type && (!x.contient || c.detail.includes(x.contient)) && (!x.scene || c.scene.includes(x.scene)));
    if (a) { acceptes.unshift({ ...c, raison: a.raison }); constats.splice(i, 1); }
  }
  fs.writeFileSync(path.join(out, `${partie}.json`), JSON.stringify({ constats, acceptes, zones }, null, 1));
  const parType = {};
  for (const c of constats) (parType[c.type] = parType[c.type] || []).push(c);
  const l = [`${partie} : ${constats.length} écart(s), ${acceptes.length} gardé(s) exprès, ${zones.length} fenêtres, menus et lignes vus`];
  for (const [t, cs] of Object.entries(parType).sort()) {
    l.push(`== ${t} : ${cs.length}`);
    for (const c of cs) l.push(`  [${c.taille}${c.variante ? ', ' + c.variante : ''}, ${c.ecrans}×] ${c.scene}${c.chemin.length ? ' → ' + c.chemin.join(' → ') : ''}\n      ${c.detail}${c.img ? `  (${c.img})` : ''}`);
  }
  if (acceptes.length) { l.push(`== gardés exprès : ${acceptes.length}`); for (const c of acceptes) l.push(`  [${c.taille}] ${c.scene} : ${c.detail.slice(0, 110)}\n      raison : ${c.raison}`); }
  fs.writeFileSync(path.join(out, `${partie}.txt`), l.join('\n') + '\n');
  if (process.argv.includes('--strict') && constats.length) process.exitCode = 1;
  console.log('\n' + l.filter((x) => x.startsWith('==') || !x.startsWith(' ')).join('\n'));
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { installer, lister, allongerTout };
