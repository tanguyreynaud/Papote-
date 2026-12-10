// Passe « de l'air sous les titres » (Tanguy, 10/12/2026 : « Que faire ? » collé au texte de la première étape).
// Chaque écran de l'appli, puis chaque fenêtre, feuille et menu ouverts en touchant chaque bouton (comme fenetres.js),
// sur l'écran courant, un petit écran et un ordinateur. Pour chaque titre d'une fenêtre ou d'une carte, on mesure
// dans le navigateur, sur l'encre du texte (pas sur les boîtes) :
//   dessus   du bord de la fenêtre (ou de ce qui précède le titre) au haut du titre
//   dessous  du bas du titre au haut de ce qui suit (texte, dessin, bouton, champ)
// Écarts :
//   titre-colle      moins de 12 px sous le titre d'une fenêtre (10 px dans une carte)
//   titre-ecrase     dans une fenêtre, moins d'air sous le titre que le tiers de l'air au-dessus
//   etapes-inegales  étapes d'une même liste séparées par des espaces différents (plus de 2 px d'écart)
// Les écarts regardés et gardés exprès sont dans titres-acceptes.txt (« taille | type | début de la signature | pourquoi »).
//   node titres.js --src=<dossier du dépôt de l'appli> [--out=<dossier>] [--temps=A|B] [--filtre=mot] [--tout] [--strict]
// --tout : écrit aussi chaque titre mesuré (titres-tous.json), pour voir d'un coup d'œil si les fenêtres sont régulières.
'use strict';

const fs = require('fs');
const path = require('path');

const MIN_FENETRE = 12;
const MIN_CARTE = 10;

// Dans la page : rend { titres: [...], ecarts: [...] }.
function mesurerTitres({ MIN_FENETRE, MIN_CARTE }) {
  const L = innerWidth;
  const vis = (e) => {
    if (!e.checkVisibility || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    if (e.closest('[inert], [aria-hidden="true"], [hidden]')) return false;
    const r = e.getBoundingClientRect();
    return r.width >= 1 && r.height >= 1 && r.right > 0 && r.left < L;
  };
  const nom = (e) => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.classList.length ? '.' + [...e.classList].slice(0, 3).join('.') : ''));
  const txt = (e, n = 40) => (e.innerText || e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const rect = (r) => ({ x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height });
  const plein = (s) => (s.backgroundColor !== 'rgba(0, 0, 0, 0)' && !/, 0\)$/.test(s.backgroundColor)) || s.backgroundImage !== 'none' || (parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== 'none');
  // Encre d'un élément : rectangles réels de son texte ; à défaut (dessin, bouton, champ, image), sa boîte.
  const encre = (e) => {
    if (e.matches('button, input, textarea, select, img, svg, video, canvas, [role=button]') || plein(getComputedStyle(e))) { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; }
    let top = 1e9; let bottom = -1e9; let left = 1e9; let right = -1e9;
    const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (!n.textContent.trim() || !vis(n.parentElement)) continue;
      const g = document.createRange(); g.selectNodeContents(n);
      for (const c of g.getClientRects()) if (c.width > 1 && c.height > 1) { top = Math.min(top, c.top); bottom = Math.max(bottom, c.bottom); left = Math.min(left, c.left); right = Math.max(right, c.right); }
    }
    return bottom < top ? null : { top, bottom, left, right };
  };
  // Fenêtre, feuille ou menu : posé au-dessus de la page ; carte : bloc de la page avec fond ou bord, et une marge intérieure.
  const FENETRES = '.dialog, .sheet, .panel, dialog, [role=dialog], .menu, .feuille';
  const conteneurDe = (t) => {
    for (let p = t.parentElement; p && p !== document.body; p = p.parentElement) {
      if (p.matches(FENETRES)) return { el: p, genre: 'fenetre' };
      const s = getComputedStyle(p);
      if (plein(s) && parseFloat(s.paddingTop) >= 8 && p.getBoundingClientRect().width > 160) return { el: p, genre: /fixed|absolute/.test(s.position) ? 'fenetre' : 'carte' };
    }
    return null;
  };
  // Ce qui suit le titre : le prochain élément visible, hors du titre, dans le même conteneur, sous le titre.
  const suivant = (t, c, bas) => {
    const w = document.createTreeWalker(c, NodeFilter.SHOW_ELEMENT);
    w.currentNode = t;
    let meilleur = null;
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (t.contains(n) || !vis(n) || /absolute|fixed/.test(getComputedStyle(n).position)) continue;
      const feuille = n.matches('button, input, textarea, select, img, svg, video, canvas') || [...n.childNodes].some((k) => k.nodeType === 3 && k.textContent.trim()) || (plein(getComputedStyle(n)) && !n.querySelector('*'));
      if (!feuille) continue;
      const r = encre(n);
      if (!r || r.bottom <= bas - 2) continue; // à côté du titre (croix, pastille sur la même ligne)
      if (r.top < bas - 2) continue;
      if (!meilleur || r.top < meilleur.r.top) meilleur = { n, r };
      if (r.top > bas + 200) break;
    }
    return meilleur;
  };
  const titres = []; const ecarts = [];
  const vus = new Set();
  for (const t of document.querySelectorAll('h1, h2, h3, h4, .dialog-title, .sheet-title, .panel-title, .card-title')) {
    if (!vis(t) || !txt(t)) continue;
    const c = conteneurDe(t);
    if (!c || vus.has(c.el)) continue;
    // Le titre de la fenêtre : son premier titre, en haut.
    const rt = encre(t); if (!rt) continue;
    const rc = c.el.getBoundingClientRect();
    if (rt.top - rc.top > 160) continue; // un titre plus bas dans une longue carte n'en est pas le titre
    vus.add(c.el);
    // Ce qui précède le titre dans le conteneur (dessin, photo) : l'air au-dessus se compte depuis lui.
    let haut = rc.top;
    for (const n of c.el.querySelectorAll('*')) {
      if (n === t || t.contains(n) || n.contains(t) || !vis(n) || /absolute|fixed/.test(getComputedStyle(n).position)) continue;
      if (!(n.matches('img, svg, button, input') || [...n.childNodes].some((k) => k.nodeType === 3 && k.textContent.trim()))) continue;
      const r = encre(n); if (r && r.bottom <= rt.top + 2 && r.bottom > haut) haut = r.bottom;
    }
    const s = suivant(t, c.el, rt.bottom);
    if (!s) continue;
    // Libellé et sa valeur (ligne de réglage), nom et sa ligne d'état : une paire serrée exprès, pas un titre et son contenu.
    if (s.n.matches('[id$="-value"], .dialog-tete-sous, .rg-qui-sous, #tablette-etat') || t.matches('[id$="-value"]')) continue;
    const dessus = Math.round((rt.top - haut) * 10) / 10;
    const dessous = Math.round((s.r.top - rt.bottom) * 10) / 10;
    const sig = `${nom(c.el)} > ${nom(t)} → ${nom(s.n)}`;
    const r = rect({ left: Math.min(rt.left, s.r.left), top: rt.top, width: Math.max(rt.right, s.r.right) - Math.min(rt.left, s.r.left), height: s.r.bottom - rt.top });
    titres.push({ genre: c.genre, sig, titre: txt(t), suite: txt(s.n, 30) || nom(s.n), dessus, dessous });
    const min = c.genre === 'fenetre' ? MIN_FENETRE : MIN_CARTE;
    if (dessous < min) ecarts.push({ type: 'titre-colle', sig, detail: `« ${txt(t)} » : ${dessous} px sous le titre avant « ${txt(s.n, 30) || nom(s.n)} » (au moins ${min} px ; ${dessus} px au-dessus)`, r });
    else if (c.genre === 'fenetre' && dessus > 0 && dessous < dessus / 3) ecarts.push({ type: 'titre-ecrase', sig, detail: `« ${txt(t)} » : ${dessous} px dessous pour ${dessus} px au-dessus`, r });
  }
  // Étapes d'une même liste : même espace entre chacune.
  for (const ol of document.querySelectorAll('.dialog-etapes, ol.etapes, .etapes')) {
    const lis = [...ol.children].filter(vis);
    if (lis.length < 3) continue;
    const e = lis.map(encre);
    if (e.some((x) => !x)) continue;
    const entre = lis.slice(1).map((li, i) => Math.round((e[i + 1].top - e[i].bottom) * 10) / 10);
    if (Math.max(...entre) - Math.min(...entre) > 2) ecarts.push({ type: 'etapes-inegales', sig: nom(ol.parentElement) + ' > ' + nom(ol), detail: `espaces entre les étapes : ${entre.join(', ')} px`, r: rect(ol.getBoundingClientRect()) });
  }
  return { titres, ecarts };
}

function acceptes() {
  const f = path.join(__dirname, 'titres-acceptes.txt');
  if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
    .map((l) => l.split(' | ').map((x) => x.trim())).map(([taille, type, sig, raison]) => ({ taille, type, sig, raison }));
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (n, d) => { const a = args.find((x) => x.startsWith(`--${n}=`)); return a ? a.split('=').slice(1).join('=') : d; };
  const src = opt('src'); const out = opt('out', path.join(__dirname, 'sortie', 'titres')); const temps = opt('temps', 'AB'); const filtre = opt('filtre', '');
  if (!src) throw new Error('--src=<dossier du dépôt de l\'appli> attendu');
  const { chromium } = require('playwright');
  const { servir, fausseVideo } = require('./commun');
  const { lister } = require('./fenetres');
  const mod = require('./famille');
  fs.mkdirSync(path.join(out, 'img'), { recursive: true });
  const { url: base, close } = await servir(path.join(src, 'web'));
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--lang=fr-FR'] });
  const video = await fausseVideo(browser);
  const tailles = [['tel', { nom: 'telephone', width: 390, height: 844, mobile: true }], ['320', { nom: 'petit-320', width: 320, height: 640, mobile: true }], ['pc', { nom: 'ordinateur', width: 1280, height: 800, mobile: true }]]
    .filter(([c]) => !opt('taille') || opt('taille').split(',').includes(c));
  const scenes = mod.SCENES.filter((s) => !s.avant && (!filtre || (s.groupe + ' ' + s.titre).toLowerCase().includes(filtre.toLowerCase())));
  const ouvrir = (scene, taille) => mod.ouvrir(browser, base, scene, taille, video);
  const constats = []; const vus = new Map(); const tous = new Map();
  let nImg = 0;
  const finir = (page) => page.evaluate(() => document.getAnimations().forEach((a) => { const t = a.effect && a.effect.getTiming(); if (t && t.iterations !== Infinity) { try { a.finish(); } catch (_) {} } })).catch(() => {});
  const noter = async (page, court, scene, pas) => {
    await finir(page);
    const res = await page.evaluate(mesurerTitres, { MIN_FENETRE, MIN_CARTE }).catch(() => null);
    if (!res) return;
    const ou = `${scene.groupe || ''} / ${scene.titre}${pas.length ? ' → ' + pas.join(' → ') : ''}`;
    for (const t of res.titres) { const cle = `${court}§${t.sig}§${t.titre.replace(/\d+/g, 'N')}`; if (!tous.has(cle)) tous.set(cle, { taille: court, ...t, scene: ou }); }
    for (const d of res.ecarts) {
      const cle = `${d.type}§${court}§${d.sig}`;
      if (vus.has(cle)) { vus.get(cle).ecrans++; continue; }
      const c = { type: d.type, taille: court, sig: d.sig, detail: d.detail, scene: ou, ecrans: 1, img: null };
      vus.set(cle, c); constats.push(c);
      try {
        const img = `${court}-${d.type}-${++nImg}.png`;
        await page.evaluate((r) => { const m = document.createElement('div'); m.id = 't-cadre'; m.style.cssText = `position:absolute;z-index:2147483647;pointer-events:none;border:2px solid #e11d48;border-radius:4px;left:${r.x - 4}px;top:${r.y - 4}px;width:${r.w + 4}px;height:${r.h + 4}px;box-sizing:content-box`; document.documentElement.appendChild(m); }, d.r);
        await page.screenshot({ path: path.join(out, 'img', img) }).catch(() => {});
        await page.evaluate(() => { const m = document.getElementById('t-cadre'); if (m) m.remove(); });
        c.img = img;
      } catch (_) { /* capture facultative */ }
    }
  };
  const progres = (t) => process.stdout.write(`\r${t}          `);

  for (const [court, taille] of tailles) {
    // A : chaque écran tel quel.
    if (temps.includes('A')) {
      const file = scenes.slice(); const total = file.length; let faits = 0;
      const ouvrier = async () => {
        for (let scene = file.shift(); scene; scene = file.shift()) {
          let o; try { o = await ouvrir(scene, taille); } catch (_) { faits++; continue; }
          try { await noter(o.page, court, scene, []); } finally { await o.ctx.close().catch(() => {}); }
          progres(`A ${court} ${++faits}/${total}`);
        }
      };
      await Promise.all([1, 2, 3, 4, 5].map(ouvrier));
    }
    // B : chaque bouton différent touché une fois (puis ce qui apparaît, jusqu'à 2 touchers).
    if (temps.includes('B')) {
      const file = []; const connus = new Set(); const listes = [];
      const idx = scenes.map((s, i) => i);
      const lire = async () => { for (let i = idx.shift(); i !== undefined; i = idx.shift()) { try { const o = await ouvrir(scenes[i], taille); listes[i] = await o.page.evaluate(lister).catch(() => []); await o.ctx.close(); } catch (_) { listes[i] = []; } } };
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
            let noms = await page.evaluate(lister);
            const avant = await page.evaluate(() => document.querySelectorAll('.dialog, .sheet, dialog[open], [role=dialog], .panel').length);
            let ok = true;
            for (let k = 0; k < job.pas.length; k++) {
              const i = noms.indexOf(job.pas[k]); if (i < 0) { ok = false; break; }
              const loc = page.locator(`[data-fb="${i}"]`);
              await loc.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
              const url = page.url();
              await loc.click({ timeout: 2000, noWaitAfter: true });
              await page.waitForTimeout(650);
              if (page.url().split('#')[0] !== url.split('#')[0]) { ok = false; break; }
              if (k < job.pas.length - 1) noms = await page.evaluate(lister);
            }
            if (ok) {
              await noter(page, court, scene, job.pas);
              const apres = await page.evaluate(() => document.querySelectorAll('.dialog, .sheet, dialog[open], [role=dialog], .panel').length);
              if (job.pas.length < 2 && apres > avant) {
                for (const n of await page.evaluate(lister)) if (!connus.has(n) && !/fermer|annuler|✕|retour/i.test(n)) { connus.add(n); file.push({ i: job.i, pas: [...job.pas, n] }); total++; }
              }
            }
          } catch (_) { /* bouton suivant */ } finally { await ctx.close().catch(() => {}); }
          progres(`B ${court} ${++faits}/${total}`);
        }
      };
      await Promise.all([1, 2, 3, 4, 5, 6].map(essayer));
    }
  }
  await browser.close(); close();
  const ok = acceptes();
  const garde = (c) => ok.find((a) => (a.taille === '*' || a.taille === c.taille) && a.type === c.type && c.sig.startsWith(a.sig));
  const neufs = constats.filter((c) => !garde(c));
  const l = [`appli : ${tous.size} titres mesurés, ${neufs.length} écart(s), ${constats.length - neufs.length} gardé(s) exprès`];
  for (const type of ['titre-colle', 'titre-ecrase', 'etapes-inegales']) {
    const cs = neufs.filter((c) => c.type === type);
    if (!cs.length) continue;
    l.push(`== ${type} : ${cs.length}`);
    for (const c of cs) l.push(`  [${c.taille}, ${c.ecrans}×] ${c.scene}\n      ${c.detail}${c.img ? `  (${c.img})` : ''}\n      signature : ${c.taille} | ${c.type} | ${c.sig}`);
  }
  fs.writeFileSync(path.join(out, 'titres.txt'), l.join('\n') + '\n');
  if (args.includes('--tout')) fs.writeFileSync(path.join(out, 'titres-tous.json'), JSON.stringify([...tous.values()], null, 1));
  console.log('\n' + l.join('\n'));
  if (args.includes('--strict') && neufs.length) process.exitCode = 1;
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { mesurerTitres, MIN_FENETRE, MIN_CARTE };
