// Test des 5 secondes (30/11/2026) : sur chaque écran, ce qu'on voit sans défiler est compté dans le navigateur.
//   mots        mots à lire sur le premier écran (hors barre de navigation)
//   pleins      boutons pleins de couleur visibles (plusieurs = on hésite)
//   titre       y a-t-il un titre (le plus gros texte, ou h1/h2) sur le premier écran
//   sousEcran   la page a un bouton plein, mais aucun sur le premier écran
// Ce sont des indices : ils désignent les écrans à regarder, le jugement se fait sur la capture.
//   node cinq.js [tablette famille admin] [--famille=<branche|dossier>] …   → sortie-cinq/cinq.json + captures
'use strict';

const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { extraire, servir, fausseVideo } = require('./commun');

const SOURCES = {
  tablette: { ref: 'origin/claude/project-thread-cmnwxy', dossier: 'android/app/src/main/assets' },
  famille: { ref: 'origin/claude/project-thread-dlattc', dossier: 'web' },
  admin: { ref: 'origin/claude/project-thread-dlattc', dossier: 'web' },
};

function compter(navSel) {
  const L = innerWidth; const H = innerHeight;
  const dessus = (e, r) => { // l'élément est-il vraiment visible à cet endroit (pas sous une fenêtre) ?
    const x = Math.min(L - 1, Math.max(0, r.left + r.width / 2)); const y = Math.min(H - 1, Math.max(0, r.top + r.height / 2));
    const t = document.elementFromPoint(x, y);
    return !!t && (t === e || e.contains(t) || t.contains(e));
  };
  const vis = (e) => e.checkVisibility && e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  // Mots visibles sur le premier écran.
  let mots = 0; let grand = 0; let titre = '';
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const t = n.textContent.trim(); if (!t) continue;
    const p = n.parentElement; if (!p || !vis(p) || /^(SCRIPT|STYLE|OPTION|NOSCRIPT)$/.test(p.tagName)) continue;
    if (navSel && p.closest(navSel)) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    const r = range.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.top >= H || r.right <= 0 || r.left >= L) continue;
    if (!dessus(p, r)) continue;
    const part = Math.max(0, Math.min(r.bottom, H) - Math.max(r.top, 0)) / r.height;
    mots += Math.round(t.split(/\s+/).length * part);
    const fs2 = parseFloat(getComputedStyle(p).fontSize);
    if (fs2 > grand && t.length > 1) { grand = fs2; titre = t.slice(0, 60); }
  }
  // Boutons.
  const sat = (c) => {
    const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null;
    const [r, g, b, a = 1] = m[1].split(/[, /]+/).map(Number); if (a < 0.6) return null;
    const mx = Math.max(r, g, b); const mn = Math.min(r, g, b); const l = (mx + mn) / 510;
    return { s: mx === mn ? 0 : (mx - mn) / (255 - Math.abs(mx + mn - 255)), l };
  };
  const plein = (b) => {
    const s = getComputedStyle(b); let c = sat(s.backgroundColor);
    if (!c && s.backgroundImage.includes('gradient')) { const m = s.backgroundImage.match(/rgba?\([^)]+\)/); c = m && sat(m[0]); }
    return !!c && ((c.s > 0.35 && c.l < 0.62) || c.l < 0.25);
  };
  const tous = [...document.querySelectorAll('button, a[href], [role=button], input[type=submit], summary, .tile')].filter((b) => {
    if (!vis(b) || b.disabled) return false; if (navSel && b.closest(navSel)) return false;
    const r = b.getBoundingClientRect(); return r.width > 8 && r.height > 8;
  });
  const vu = (b) => { const r = b.getBoundingClientRect(); return r.bottom > 0 && r.top < H - 8 && r.right > 0 && r.left < L && dessus(b, r); };
  const nomB = (b) => (b.innerText || b.getAttribute('aria-label') || b.value || '').replace(/\s+/g, ' ').trim().slice(0, 30);
  const pleinsTous = tous.filter(plein);
  const pleins = pleinsTous.filter(vu).filter((b) => { const r = b.getBoundingClientRect(); return r.width >= 60 || nomB(b).length > 2; });
  return {
    mots, gros: titre, grand: Math.round(grand),
    actions: tous.filter(vu).length,
    pleins: pleins.map(nomB),
    sousEcran: pleins.length === 0 && pleinsTous.length > 0 ? pleinsTous.map(nomB).slice(0, 3) : [],
    defile: Math.round(document.documentElement.scrollHeight / H * 10) / 10,
  };
}

const NAV = { famille: '.bottom-nav, nav.nav, .nav-item', admin: 'nav, .menu-lateral, aside', tablette: '' };

async function main() {
  const args = process.argv.slice(2);
  for (const a of args.filter((x) => x.startsWith('--'))) { const [k, v] = a.slice(2).split('='); if (SOURCES[k] && v) SOURCES[k].ref = v; }
  const quoi = args.filter((a) => !a.startsWith('--')); if (!quoi.length) quoi.push('tablette', 'famille', 'admin');
  const sortie = process.env.SORTIE || path.join(__dirname, 'sortie-cinq');
  fs.mkdirSync(sortie, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--lang=fr-FR'] });
  const video = await fausseVideo(browser);
  const tout = [];
  for (const partie of quoi) {
    const mod = require(`./${partie}`);
    const src = SOURCES[partie];
    const { dir, version } = extraire(src.ref, src.dossier);
    const serveur = await servir(dir);
    const travaux = [];
    let n = 0;
    for (const scene of mod.SCENES) {
      const tailles = partie === 'admin' ? scene.tailles.map((t) => ({ ...mod.TAILLES[t], court: t })) : mod.TAILLES.map((t) => ({ ...t, court: partie === 'tablette' ? 'tab' : 'tel' }));
      for (const taille of tailles) { n++; if (!scene.avant) travaux.push({ scene, taille, n }); }
    }
    const total = travaux.length; let faits = 0;
    const seuls = process.env.SCENES ? process.env.SCENES.split(',').map(Number) : null;
    async function ouvrier() {
      for (let job = travaux.shift(); job; job = travaux.shift()) {
        const { scene, n: num } = job;
        if (seuls && !seuls.includes(num)) continue;
        const taille = scene.paysage ? { ...job.taille, width: job.taille.height, height: job.taille.width } : job.taille;
        const lettre = { tablette: 'T', famille: 'F', admin: 'A' }[partie];
        const r = { id: lettre + num, partie, taille: taille.court, groupe: scene.groupe || '', titre: scene.titre };
        try {
          const { ctx, page, erreurs } = await mod.ouvrir(browser, serveur.url, scene, taille, video);
          await page.evaluate(() => document.getAnimations().forEach((a) => { const t = a.effect && a.effect.getTiming(); if (t && t.iterations !== Infinity) { try { a.finish(); } catch (_) {} } })).catch(() => {});
          Object.assign(r, await page.evaluate(compter, NAV[partie]));
          r.erreurs = erreurs;
          r.img = `${r.id}.jpg`;
          await page.screenshot({ path: path.join(sortie, r.img), type: 'jpeg', quality: 70 }).catch(() => { r.img = null; });
          await ctx.close();
        } catch (e) { r.erreurs = ['outil : ' + e.message.split('\n')[0]]; }
        tout.push(r);
        process.stdout.write(`\r  ${partie} ${++faits}/${total}   `);
      }
    }
    await Promise.all([ouvrier(), ouvrier(), ouvrier(), ouvrier()]);
    serveur.close();
    console.log(`\n${partie} (${version})`);
  }
  await browser.close();
  tout.sort((a, b) => a.id.localeCompare(b.id, 'fr', { numeric: true }));
  fs.writeFileSync(path.join(sortie, `cinq-${quoi.join('-')}.json`), JSON.stringify(tout, null, 1));
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { compter };
