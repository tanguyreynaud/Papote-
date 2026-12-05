// Rien de brusque (Tanguy, 01/12 et 03/12 : « est-ce que les tests vérifient que les anims n'actualisent pas toute
// la page, de partout ? »). Pour chaque bouton différent du site, de l'app famille, de la tablette et de l'admin (le
// premier écran où il apparaît), on rouvre l'écran, animations permises, on le touche et on filme la page image par
// image pendant 1,5 s (le serveur simulé répond normalement). On vérifie :
//   1. que la page ne se recharge pas en entier : le document d'avant doit toujours être là, sauf si le bouton est
//      un lien vers une AUTRE page du site vitrine (le site a plusieurs pages, c'est normal) ;
//   2. qu'aucun gros bloc (au moins 5 % de l'écran : fenêtre, carte, page, liste) n'apparaît d'un coup : à la
//      première image où il est visible, lui ou un parent doit être en fondu, en glissement ou en cours d'animation ;
//   3. qu'aucun bouton n'apparaît pendant un chargement : tant qu'une roue, une carte fantôme ou un « Un instant… »
//      (aria-busy) est à l'écran, pas de nouveau bouton visible à côté (Tanguy, 01/12 14 h 33).
// Les disparitions (fenêtre qui se ferme) sont notées dans le rapport mais ne font pas échouer : le fondu à la
// fermeture n'est pas encore fait partout (voir MEMORY « Admin : fondu à la fermeture des fenêtres »).
// Écarts regardés et gardés : fluide-acceptes.txt. Tout autre écart fait échouer « node galerie.js --fluide ».
'use strict';

const fs = require('fs');
const path = require('path');
const { lister, SEL } = require('./boutons');

const FILM_MS = 1500;
const AIRE_MIN = 0.05;

function partieDe(nom) {
  const mod = require(`./${nom}`);
  if (nom === 'admin') return { mod, scenes: mod.SCENES, tailleDe: (s) => mod.TAILLES[(s.tailles || ['pc'])[0]] };
  if (nom === 'famille') return { mod, scenes: mod.SCENES.filter((s) => !s.avant), tailleDe: () => mod.TAILLES[0] };
  const tailles = Array.isArray(mod.TAILLES) ? mod.TAILLES : Object.values(mod.TAILLES);
  // Site : le téléphone d'abord (c'est là que tout se voit le plus).
  return { mod, scenes: mod.SCENES, tailleDe: () => tailles.find((t) => t.mobile) || tailles[0] };
}

// Posé dans la page juste avant le toucher : regarde chaque image jusqu'à la fin du film.
function filmer([aireMin]) {
  const w = window;
  w.__docPapote = true;
  const F = w.__film = { ev: [], t0: 0, fini: false };
  const A = innerWidth * innerHeight;
  const CHARGE = '[aria-busy="true"], .spinner, .spinner-inline, .roue, .roue-attente, .boot-spin, .fantome, .fantome-ligne, .fantome-page, .chargement, .pending-spin';
  const BOUTON = 'button, [role=button], input[type=submit], input[type=button], a.primary, a.secondary, a.btn';
  const nom = (el) => {
    let s = el.tagName.toLowerCase(); if (el.id) s += '#' + el.id;
    const c = (el.getAttribute('class') || '').trim().split(/\s+/).filter((k) => k && !/^(entre|sort|fondu|ouvert|ferme|closing|change|charge|actif|on)$/.test(k)).slice(0, 3).join('.');
    if (c) s += '.' + c;
    return s;
  };
  const chemin = (el) => { const p = []; for (let e = el; e && e !== document.body && p.length < 3; e = e.parentElement) p.unshift(nom(e)); return p.join(' > '); };
  const vu = (el) => {
    if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  };
  // Lui, un parent ou un enfant direct en mouvement (animation, transition, opacité en cours de fondu).
  const anime = (el) => {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      try { if (e.getAnimations().some((a) => a.playState === 'running' || a.playState === 'pending')) return true; } catch (x) { /* rien */ }
      if (parseFloat(getComputedStyle(e).opacity) < 0.99) return true;
    }
    try { for (const k of el.children) if (k.getAnimations().some((a) => a.playState === 'running' || a.playState === 'pending')) return true; } catch (x) { /* rien */ }
    // Fenêtre <dialog> : son fond (::backdrop) ou son contenu s'anime.
    try { if (el.getAnimations({ subtree: true }).some((a) => a.playState === 'running')) return true; } catch (x) { /* rien */ }
    return false;
  };
  // Tout ce qui est rendu (même hors de l'écran ou caché sous une fenêtre) : un bloc qui entre dans l'écran parce
  // que la page défile, ou qui réapparaît quand la fenêtre posée dessus s'en va, n'est pas une apparition.
  const rendus = () => new Set([...document.body.querySelectorAll('*')].filter((el) => el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })));
  const blocs = (r0) => {
    const m = new Map();
    for (const el of r0) {
      if (/^(SCRIPT|STYLE|svg|path|BR|VIDEO|CANVAS|IMG|SOURCE|OPTION)$/.test(el.tagName)) continue;
      const r = el.getBoundingClientRect();
      const aire = (Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0))) / A;
      if (aire >= aireMin) m.set(el, aire);
    }
    return m;
  };
  // Bouton vraiment à portée : visible et pas caché sous une fenêtre, un voile ou une feuille posés dessus.
  const dessus = (el) => {
    const r = el.getBoundingClientRect();
    const x = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1);
    const y = Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1);
    const h = document.elementFromPoint(x, y);
    return Boolean(h) && (h === el || el.contains(h));
  };
  const auDessus = (el) => {
    const r = el.getBoundingClientRect();
    const h = document.elementFromPoint(Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1), Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1));
    return Boolean(h) && (h === el || el.contains(h) || h.contains(el));
  };
  const boutons = () => new Set([...document.querySelectorAll(BOUTON)].filter((b) => vu(b) && dessus(b)));
  // Liste redessinée à l'identique (mêmes lignes, même texte, même place) : rien ne change à l'œil.
  const texte = (el) => (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 120);
  const pareil = (el, carte) => {
    const r = el.getBoundingClientRect();
    const t = texte(el);
    for (const [x] of carte) {
      if (x === el || x.tagName !== el.tagName) continue;
      const q = x.getBoundingClientRect();
      const ancienne = x.__fluide || (x.isConnected ? { r: q, t: texte(x) } : null);
      if (!ancienne) continue;
      if (Math.abs(ancienne.r.top - r.top) < 6 && Math.abs(ancienne.r.left - r.left) < 6 && Math.abs(ancienne.r.width - r.width) < 6 && Math.abs(ancienne.r.height - r.height) < 6 && ancienne.t === t) return true;
    }
    return false;
  };
  // Une ligne retirée du document n'a plus ni place ni texte : on les garde de l'image d'avant.
  const noter = (carte) => { for (const [el] of carte) el.__fluide = { r: el.getBoundingClientRect(), t: texte(el) }; };
  let rendusAvant = rendus();
  let avant = blocs(rendusAvant);
  noter(avant);
  // Déjà là avant le toucher, même caché sous une fenêtre : un bouton découvert quand la fenêtre s'en va n'est pas nouveau.
  const boutonsAvant = new Set([...document.querySelectorAll(BOUTON)].filter(vu));
  const tour = () => {
    if (F.fini || !document.body) return;
    const t = Math.round(performance.now() - F.t0);
    const r0 = rendus();
    const maintenant = blocs(r0);
    for (const [el, aire] of maintenant) {
      if (rendusAvant.has(el)) continue;
      if (pareil(el, avant)) continue;
      if (el.parentElement && maintenant.has(el.parentElement) && !rendusAvant.has(el.parentElement)) continue; // seul le bloc du haut
      if (!anime(el)) F.ev.push({ type: 'apparait', ch: chemin(el), aire: Math.round(aire * 100), t, txt: (el.innerText || '').trim().slice(0, 40).replace(/\s+/g, ' ') });
    }
    for (const [el, aire] of avant) {
      if (r0.has(el)) continue;
      if (el.parentElement && avant.has(el.parentElement) && !r0.has(el.parentElement)) continue;
      if (el.isConnected && anime(el)) continue;
      F.ev.push({ type: 'disparait', ch: chemin(el), aire: Math.round(aire * 100), t });
    }
    rendusAvant = r0;
    noter(maintenant);
    avant = maintenant;
    // Roue d'une fenêtre en train de se fermer : le chargement est fini, la fenêtre part en fondu.
    // Roue cachée sous une fenêtre posée dessus : c'est l'écran du dessous qui attend, pas ce qu'on regarde.
    const charge = [...document.querySelectorAll(CHARGE)].filter((c) => vu(c) && auDessus(c) && !c.closest('.closing, .ferme, .sort, .voile-sortie'));
    if (charge.length) {
      for (const b of boutons()) {
        if (boutonsAvant.has(b) || charge.some((c) => c.contains(b) || b.contains(c))) continue;
        F.ev.push({ type: 'bouton-pendant-chargement', ch: chemin(b), t, txt: (b.innerText || b.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 30), charge: chemin(charge[0]) });
        boutonsAvant.add(b); // une fois par bouton
      }
    }
    requestAnimationFrame(tour);
  };
  F.t0 = performance.now();
  requestAnimationFrame(tour);
}

async function essayer(partie, browser, base, scene, taille, nom, partieNom) {
  const { ctx, page } = await partie.mod.ouvrir(browser, base, scene, taille);
  try {
    page.on('dialog', (d) => d.dismiss().catch(() => {}));
    // Les captures de la galerie coupent parfois les animations (prefers-reduced-motion) : ici on les veut.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForTimeout(300);
    const noms = await page.evaluate(lister, SEL);
    const i = noms.indexOf(nom);
    if (i < 0) return null;
    const loc = page.locator(`[data-bouton="${i}"]`);
    await loc.scrollIntoViewIfNeeded({ timeout: 2000 });
    // Liens qui sortent (téléphone, e-mail, autre site, nouvel onglet) : la page ne bouge pas, c'est normal.
    const sortant = await loc.evaluate((el) => {
      const a = el.closest('a[href]');
      if (!a) return false;
      if (/^(tel|mailto|sms):/.test(a.getAttribute('href')) || a.target === '_blank') return true;
      return new URL(a.href, location.href).origin !== location.origin;
    }).catch(() => false);
    if (sortant) return { problemes: [], notes: [] };
    await page.waitForTimeout(400); // fin des fondus de l'ouverture
    const avant = new URL(page.url());
    await page.evaluate(filmer, [AIRE_MIN]);
    await loc.click({ timeout: 2000, noWaitAfter: true });
    await page.waitForTimeout(FILM_MS);
    const etat = await page.evaluate(() => ({ doc: Boolean(window.__docPapote), ev: (window.__film && window.__film.ev) || [] })).catch(() => ({ doc: false, ev: [] }));
    const problemes = [];
    const notes = [];
    if (!etat.doc) {
      const apres = new URL(page.url());
      const memePage = apres.pathname.replace(/\/(index\.html)?$/, '/') === avant.pathname.replace(/\/(index\.html)?$/, '/');
      // Site vitrine : un lien vers une autre page est une vraie page à charger (site à plusieurs pages).
      if (memePage) problemes.push({ type: 'recharge', detail: `toute la page se recharge (${apres.pathname}${apres.search})` });
      else if (partieNom !== 'vitrine') problemes.push({ type: 'recharge', detail: `toute la page est remplacée (${avant.pathname} → ${apres.pathname})` });
      return { problemes, notes };
    }
    const vus = new Set();
    for (const e of etat.ev) {
      const k = `${e.type} ${e.ch}`;
      if (vus.has(k)) continue;
      vus.add(k);
      if (e.type === 'apparait') problemes.push({ type: 'sec', detail: `${e.ch} (${e.aire} % de l'écran) apparaît d'un coup après ${e.t} ms${e.txt ? ` « ${e.txt} »` : ''}` });
      else if (e.type === 'bouton-pendant-chargement') problemes.push({ type: 'bouton-chargement', detail: `bouton ${e.ch}${e.txt ? ` « ${e.txt} »` : ''} visible pendant le chargement ${e.charge}` });
      else notes.push({ type: 'disparition', detail: `${e.ch} (${e.aire} %) disparaît d'un coup après ${e.t} ms` });
    }
    return { problemes, notes };
  } catch (e) {
    if (process.env.DEBUG) console.log('\n', nom, e.message.split('\n')[0]);
    return null;
  } finally {
    await ctx.close();
  }
}

// --- Ajout du 05/12 (Tanguy : de « Mon profil » à « La famille », le bleu passait par « La tablette » et clignotait
// avant de se poser) --- Les trois choix en haut de Réglages : le fond bleu va d'un trait de l'ancien choix au nouveau.
// À chaque image, on prend le milieu de tout ce qui est bleu dans les choix visibles (fond d'un bouton, ou fond qui
// glisse dessous) : il doit avancer toujours dans le même sens, sans revenir en arrière ni disparaître en route. Les
// touchers du balayage général ne passent que sur le premier écran où chaque bouton apparaît : ces cas-là sont joués
// en plus, d'un écran à l'autre (« Mon profil » est une autre page que « La tablette » et « La famille »).
const GLISSEMENTS = {
  famille: [
    { scene: 'Profil : abonnement actif', toucher: '#view-profile [data-reglages-choix="famille"]', nom: '« Mon profil » → « La famille »' },
    { scene: 'Profil : abonnement actif', toucher: '#view-profile [data-reglages-choix="tablette"]', nom: '« Mon profil » → « La tablette »' },
    { scene: 'Réglages (propriétaire)', toucher: '#view-settings [data-reglages-choix="famille"]', nom: '« La tablette » → « La famille »' },
    { scene: 'Réglages : La famille (responsable)', toucher: '#view-settings [data-reglages-choix="profil"]', nom: '« La famille » → « Mon profil »' },
  ],
};

// Posé dans la page juste avant le toucher : le milieu du bleu des choix, image par image.
function suivreBleu([sel]) {
  const serie = [];
  const t0 = performance.now();
  const bleu = (c) => { const m = /rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?/.exec(c); return m && +m[3] > +m[1] + 30 ? (m[4] == null ? 1 : +m[4]) : 0; };
  const matrice = (t) => { const m = /matrix\(([^)]+)\)/.exec(t); return m ? m[1].split(',').map(Number) : [1, 0, 0, 1, 0, 0]; };
  let fini = false;
  const tour = () => {
    if (fini) return;
    let somme = 0;
    let poids = 0;
    for (const g of document.querySelectorAll(sel)) {
      const rg = g.getBoundingClientRect();
      if (!g.checkVisibility({ checkOpacity: true }) || rg.width < 2) continue;
      for (const b of g.querySelectorAll('button')) {
        const r = b.getBoundingClientRect();
        const a = bleu(getComputedStyle(b).backgroundColor) * r.width;
        if (a > 0) { somme += a * (r.left + r.width / 2); poids += a; }
      }
      const av = getComputedStyle(g, '::before');
      const w = parseFloat(av.width) || 0;
      if (av.content !== 'none' && w > 0) {
        const a = bleu(av.backgroundColor) * w;
        const x = rg.left + parseFloat(getComputedStyle(g).borderLeftWidth || 0) + (parseFloat(av.left) || 0) + matrice(av.transform)[4] + w / 2;
        if (a > 0) { somme += a * x; poids += a; }
      }
    }
    serie.push({ t: Math.round(performance.now() - t0), x: poids ? Math.round(somme / poids * 10) / 10 : null });
    requestAnimationFrame(tour);
  };
  requestAnimationFrame(tour);
  window.__bleu = () => { fini = true; return serie; };
}

// Une série d'images : null si le bleu va droit de son départ à son arrivée, sinon ce qui ne va pas.
function jugerGlissement(serie) {
  const i0 = serie.findIndex((p) => p.x != null);
  if (i0 < 0) return 'aucun fond bleu dans les choix';
  let fin = serie.length - 1;
  while (serie[fin].x == null) fin--;
  const pts = serie.slice(i0, fin + 1);
  const trou = pts.find((p) => p.x == null);
  if (trou) return `le fond bleu disparaît après ${trou.t} ms`;
  const sens = Math.sign(pts[pts.length - 1].x - pts[0].x);
  if (!sens) return null;
  for (let i = 1; i < pts.length; i++) {
    const recul = (pts[i].x - pts[i - 1].x) * sens;
    if (recul < -1.5) return `le fond bleu revient en arrière de ${Math.round(-recul)} px après ${pts[i].t} ms (de ${pts[0].x} à ${pts[pts.length - 1].x}, passé par ${pts[i - 1].x} puis ${pts[i].x})`;
  }
  return null;
}

async function glissements(partie, browser, base, nom) {
  const soucis = [];
  const vus = [];
  for (const cas of GLISSEMENTS[nom] || []) {
    const scene = partie.scenes.find((s) => s.titre === cas.scene);
    if (!scene) { soucis.push({ scene: cas.scene, bouton: cas.nom, type: 'glisse', detail: 'écran introuvable dans la galerie' }); continue; }
    const { ctx, page } = await partie.mod.ouvrir(browser, base, scene, partie.tailleDe(scene));
    try {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.evaluate(() => scrollTo(0, 0));
      await page.waitForTimeout(500);
      await page.evaluate(suivreBleu, ['.reglages-choix']);
      await page.locator(cas.toucher).click({ timeout: 2000, noWaitAfter: true });
      await page.waitForTimeout(900);
      const serie = await page.evaluate(() => window.__bleu());
      const detail = jugerGlissement(serie);
      if (detail) soucis.push({ scene: scene.titre, bouton: cas.nom, type: 'glisse', detail });
      else vus.push(cas.nom);
    } catch (e) {
      soucis.push({ scene: scene.titre, bouton: cas.nom, type: 'glisse', detail: `pas pu être joué (${e.message.split('\n')[0]})` });
    } finally {
      await ctx.close();
    }
  }
  return { soucis, vus };
}

function acceptes() {
  const f = path.join(__dirname, 'fluide-acceptes.txt');
  if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => {
    const [partie, type, scene, contient, raison] = l.split('|').map((x) => x.trim());
    return { partie, type, scene, contient, raison };
  });
}

function accepte(liste, partie, s) {
  return liste.find((a) => a.partie === partie && (a.type === '*' || a.type === s.type)
    && (!a.scene || a.scene === '*' || s.scene.includes(a.scene))
    && (!a.contient || `${s.bouton} ${s.detail}`.includes(a.contient)));
}

// partie : 'vitrine', 'famille', 'tablette' ou 'admin'. Rend { total, soucis, notes, acceptes }.
async function balayer({ browser, base, partie: nom, progression }) {
  const partie = partieDe(nom);
  const { scenes, tailleDe } = partie;
  const filtre = process.env.FLUIDE_SCENES ? new RegExp(process.env.FLUIDE_SCENES, 'i') : null;
  const parScene = new Array(scenes.length);
  let faits = 0;
  const file1 = scenes.map((s, i) => i).filter((i) => !filtre || filtre.test(scenes[i].titre));
  const n1 = file1.length;
  async function lire() {
    for (let i = file1.shift(); i !== undefined; i = file1.shift()) {
      try {
        const { ctx, page } = await partie.mod.ouvrir(browser, base, scenes[i], tailleDe(scenes[i]));
        parScene[i] = await page.evaluate(lister, SEL).catch(() => []);
        await ctx.close();
      } catch (e) { parScene[i] = []; }
      progression(`${nom} : boutons des écrans ${++faits}/${n1}`);
    }
  }
  await Promise.all([lire(), lire(), lire(), lire()]);
  const vus = new Set();
  const file2 = [];
  scenes.forEach((s, i) => { for (const b of parScene[i] || []) if (!vus.has(b)) { vus.add(b); file2.push({ i, nom: b }); } });
  const n0 = file2.length;
  const liste = acceptes();
  const soucis = [];
  const gardes = [];
  const notes = [];
  // Boutons que la sonde n'a pas pu toucher (plus à l'écran, recouvert, clic sans effet en 2 s) : dits dans le
  // rapport, pour qu'un balayage vert ne puisse pas vouloir dire « presque rien n'a été regardé » (relecture du 03/12).
  const rates = [];
  faits = 0;
  async function toucher() {
    for (let job = file2.shift(); job; job = file2.shift()) {
      const scene = scenes[job.i];
      const r = await essayer(partie, browser, base, scene, tailleDe(scene), job.nom, nom);
      if (!r) rates.push({ scene: scene.titre, bouton: job.nom });
      for (const p of (r && r.problemes) || []) {
        const s = { scene: scene.titre, bouton: job.nom, ...p };
        const a = accepte(liste, nom, s);
        if (a) gardes.push({ ...s, raison: a.raison }); else soucis.push(s);
      }
      for (const p of (r && r.notes) || []) notes.push({ scene: scene.titre, bouton: job.nom, ...p });
      progression(`${nom} : ${++faits}/${n0} boutons touchés et filmés`);
    }
  }
  await Promise.all([toucher(), toucher(), toucher(), toucher()]);
  // Le fond bleu des choix de Réglages, d'un écran à l'autre (ajout du 05/12, voir GLISSEMENTS).
  const g = await glissements(partie, browser, base, nom);
  soucis.push(...g.soucis);
  // Plus de la moitié des boutons jamais touchés : la sonde ne regarde plus grand-chose, c'est un échec en soi.
  if (n0 && rates.length > n0 / 2) soucis.push({ scene: '(toute la partie)', bouton: '(sonde)', type: 'sonde', detail: `${rates.length} boutons sur ${n0} n'ont pas pu être touchés : le balayage ne prouve plus rien` });
  return { total: n0, soucis, gardes, notes, rates, glisses: g.vus };
}

function rapport(parties, dossier) {
  const lignes = [];
  const tri = (a, b) => a.scene.localeCompare(b.scene) || a.bouton.localeCompare(b.bouton);
  let total = 0;
  for (const { nom, version, total: n, soucis, gardes, notes, rates = [], glisses = [] } of parties) {
    lignes.push(`${nom} (${version}) : ${n - rates.length} boutons sur ${n} touchés et filmés ${FILM_MS / 1000} s, ${soucis.length} souci(s), ${gardes.length} gardé(s), ${notes.length} disparition(s) sèche(s) notée(s), ${rates.length} bouton(s) non touché(s)`);
    if (glisses.length) lignes.push(`  Choix de Réglages, le fond bleu va droit d'un choix à l'autre : ${glisses.join(' ; ')}`);
    for (const p of soucis.sort(tri)) lignes.push(`  - ${p.scene} : ${p.bouton} : ${p.detail}`);
    if (gardes.length) lignes.push('  Gardés (fluide-acceptes.txt) :');
    for (const p of gardes.sort(tri)) lignes.push(`    · ${p.scene} : ${p.bouton} : ${p.detail} — ${p.raison}`);
    if (notes.length) lignes.push('  Disparitions sèches (pour information, ne font pas échouer) :');
    for (const p of notes.sort(tri)) lignes.push(`    · ${p.scene} : ${p.bouton} : ${p.detail}`);
    if (rates.length) lignes.push('  Boutons non touchés (pas regardés par ce balayage) :');
    for (const p of rates.sort(tri)) lignes.push(`    · ${p.scene} : ${p.bouton}`);
    total += soucis.length;
  }
  const fichier = path.join(dossier, process.env.FLUIDE_RAPPORT || 'fluide.txt');
  fs.writeFileSync(fichier, lignes.join('\n') + '\n');
  return { fichier, texte: lignes.join('\n'), soucis: total };
}

module.exports = { balayer, rapport, filmer, essayer, acceptes, accepte, suivreBleu, jugerGlissement, glissements };
