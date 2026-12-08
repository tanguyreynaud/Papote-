// Aucun bouton sans effet (Tanguy, 30/10 : « l'utilisateur doit toujours savoir si ça charge, si le bouton a été
// appuyé »). Pour chaque bouton différent de l'app famille et de l'admin (le premier écran où il apparaît), on
// rouvre l'écran, on bloque le serveur (il ne répond jamais), on touche le bouton et on regarde l'écran pendant
// 0,7 s : il doit se passer quelque chose de visible (roue, texte du bouton changé, fenêtre, message, autre page, choix
// d'un fichier, nouvel onglet d'un lien externe…). Sinon le bouton est signalé : c'est ce que vit quelqu'un qui touche et ne voit rien venir.
// Chaque écran est aussi rafraîchi une fois : il doit revenir, sans erreur ni écran vide.
// Ne vérifie pas le message de fin (réussite ou erreur) une fois que le serveur répond : à regarder dans la galerie.
'use strict';

const fs = require('fs');
const path = require('path');

const SEL = 'button, [role=button], input[type=submit], input[type=button], a.primary, a.secondary, a.btn';

// Boutons visibles et touchables de l'écran, chacun marqué data-bouton=i. Rend leurs noms (id ou texte).
function lister(sel) {
  const noms = [];
  const vus = [...document.querySelectorAll(sel)].filter((el) => {
    if (el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[hidden], [inert]')) return false;
    // Choix déjà fait (onglet ouvert, thème choisi, case cochée) : le retoucher ne change rien, c'est normal.
    if (['aria-pressed', 'aria-checked', 'aria-selected'].some((k) => el.getAttribute(k) === 'true') || el.hasAttribute('aria-current')
      || /\b(active|on|selected|actif)\b/.test(el.className)) return false;
    const st = getComputedStyle(el);
    if (st.visibility === 'hidden' || st.display === 'none' || Number(st.opacity) <= 0.05) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) return false;
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const b = el.getBoundingClientRect();
    const dessus = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    return Boolean(dessus) && (dessus === el || el.contains(dessus));
  });
  window.scrollTo(0, 0);
  vus.forEach((el, i) => {
    el.dataset.bouton = String(i);
    const texte = (el.getAttribute('aria-label') || el.textContent || el.value || el.title || '').trim().replace(/\s+/g, ' ').slice(0, 50);
    noms.push(el.id ? `#${el.id}${texte ? ` « ${texte} »` : ''}` : `« ${texte || el.tagName.toLowerCase()} »`);
  });
  return noms;
}

// Note tout ce qui change à l'écran ; ce qui bouge déjà tout seul (horloge, animations) avant le toucher est ignoré.
function guetter() {
  const w = window;
  w.__changes = [];
  w.__toucheA = 0;
  w.__signal = '';
  // Retours que le navigateur ou le téléphone montrent eux-mêmes : bulle « Remplissez ce champ », impression,
  // feuille de partage, clavier qui s'ouvre sur un champ.
  document.addEventListener('invalid', () => { w.__signal = 'champ à remplir'; }, true);
  w.print = () => { w.__signal = 'impression'; };
  if (navigator.share) navigator.share = async () => { w.__signal = 'partage'; };
  document.addEventListener('focusin', (e) => { if (w.__toucheA && e.target.matches('input, textarea, [contenteditable]')) w.__signal = 'champ touché'; }, true);
  const visible = (n) => {
    const el = n && (n.nodeType === 1 ? n : n.parentElement);
    return Boolean(el && el.isConnected && el.getClientRects().length);
  };
  new MutationObserver((recs) => {
    for (const r of recs) {
      if (r.type === 'attributes' && r.attributeName === 'data-bouton') continue;
      // Attribut remis à la même valeur (hidden = true sur un élément déjà caché…) : rien ne change à l'écran.
      if (r.type === 'attributes' && r.oldValue === r.target.getAttribute(r.attributeName)) continue;
      // Un bouton seulement grisé ne compte pas (Tanguy, 08/12 : « Recevoir le lien » pâlissait sans roue ni mot, et le
      // balayage le comptait comme un effet visible). Il faut autre chose avec : roue, texte changé, message, fenêtre…
      // (Grisé puis retiré de l'écran par la feuille de style, comme « Passer en vidéo » : il a disparu, cela se voit.)
      if (r.type === 'attributes' && r.attributeName === 'disabled' && visible(r.target)) continue;
      const cible = r.target.nodeType === 1 ? r.target : r.target.parentElement;
      const montre = r.type === 'attributes' ? (['hidden', 'class', 'style', 'open', 'disabled', 'aria-busy'].includes(r.attributeName) || visible(cible))
        : (visible(cible) || [...r.removedNodes].some((x) => x.nodeType === 1 || (x.textContent || '').trim()));
      if (montre) w.__changes.push({ t: performance.now(), cible });
    }
  }).observe(document, { subtree: true, childList: true, attributes: true, attributeOldValue: true, characterData: true });
}

function bilan() {
  const w = window;
  if (w.__signal) return 1;
  const avant = new Set(w.__changes.filter((c) => c.t < w.__toucheA).map((c) => c.cible));
  return w.__changes.filter((c) => c.t >= w.__toucheA && !avant.has(c.cible)).length;
}

async function essayer(mod, browser, base, scene, taille, nom) {
  const { ctx, page } = await mod.ouvrir(browser, base, scene, taille);
  try {
    let evenement = '';
    page.on('popup', () => { evenement = 'fenêtre'; });
    ctx.on('page', () => { evenement = 'fenêtre'; });
    page.on('filechooser', () => { evenement = 'fichier'; });
    page.on('download', () => { evenement = 'téléchargement'; });
    page.on('dialog', (d) => { evenement = 'dialogue'; d.dismiss().catch(() => {}); });
    page.on('framenavigated', (f) => { if (f === page.mainFrame()) evenement = 'navigation'; });
    await page.evaluate(() => { window.__fonctionsBloquees = true; });
    const noms = await page.evaluate(lister, SEL);
    const i = noms.indexOf(nom);
    if (i < 0) return null; // l'écran a changé entre-temps : rien à juger
    const loc = page.locator(`[data-bouton="${i}"]`);
    await loc.scrollIntoViewIfNeeded({ timeout: 2000 });
    const url = page.url();
    evenement = '';
    await page.evaluate(guetter);
    await page.waitForTimeout(500);
    await page.evaluate(() => { window.__toucheA = performance.now(); });
    // Lien vers un autre site dans un nouvel onglet (« État de Firebase ↗ ») : l'onglet qui s'ouvre est le retour
    // visible. Sur une machine chargée (GitHub, 4 essais en parallèle), il met parfois plus de 0,7 s à apparaître :
    // on l'attend jusqu'à 5 s plutôt que de signaler le lien (faux « rien ne bouge » du 05/11 sur dlattc).
    // Lien « Appeler le 06… » ou « Écrire un e-mail » (tel:, mailto:) : le téléphone ouvre son appli d'appel ou de
    // courrier, la page ne bouge pas et c'est normal (bloc « Impayé » de l'admin, 30/11).
    if (await loc.evaluate((el) => el.matches('a[href^="tel:"], a[href^="mailto:"]')).catch(() => false)) return '';
    const nouvelOnglet = await loc.evaluate((el) => el.matches('a[href][target="_blank"]')).catch(() => false);
    const onglet = nouvelOnglet ? ctx.waitForEvent('page', { timeout: 5000 }).then(() => { evenement = 'fenêtre'; }, () => {}) : null;
    // Formulaire : ses champs obligatoires vides sont remplis d'abord, pour que le toucher aille jusqu'au serveur
    // (08/12 : « Recevoir le lien » touché champ vide s'arrêtait à « Remplissez ce champ », et son attente sans roue
    // n'était jamais regardée).
    await page.evaluate(() => { window.__remplitA = performance.now(); });
    await loc.evaluate((el) => {
      const form = el.form || el.closest('form');
      if (!form) return;
      const VALEURS = { email: 'essai@exemple.fr', tel: '0612345678', number: '1', url: 'https://exemple.fr', date: '2030-01-15', time: '10:00', password: 'motdepasse1' };
      for (const c of form.querySelectorAll('input[required], textarea[required]')) {
        if (c.value || c.disabled || c.readOnly || !c.getClientRects().length || ['checkbox', 'radio', 'file', 'hidden'].includes(c.type)) continue;
        c.value = VALEURS[c.type] || 'Essai';
        c.dispatchEvent(new Event('input', { bubbles: true }));
        c.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }).catch(() => {});
    // Ce que le remplissage a fait bouger (proposition sous l'adresse, compteur) n'est ni un effet du toucher, ni une
    // chose « qui bougeait déjà toute seule ».
    await page.waitForTimeout(80);
    await page.evaluate(() => { const w = window; w.__changes = w.__changes.filter((c) => c.t < w.__remplitA); w.__signal = ''; w.__toucheA = performance.now(); });
    await loc.click({ timeout: 2000, noWaitAfter: true });
    await page.waitForTimeout(700);
    if (!evenement && onglet) await onglet;
    if (evenement || page.url() !== url) { if (process.env.DEBUG) console.log('\n', nom, '→', evenement || 'url'); return ''; }
    const n = await page.evaluate(bilan).catch(() => 1); // page partie ailleurs : il s'est passé quelque chose
    if (process.env.DEBUG) console.log('\n', nom, '→', n, await page.evaluate(() => window.__changes.filter((c) => c.t >= window.__toucheA).slice(0, 3).map((c) => (c.cible && (c.cible.id || c.cible.className || c.cible.tagName)))).catch(() => ''));
    return n ? '' : 'rien ne bouge à l\'écran quand on le touche';
  } catch (e) {
    return null;
  } finally {
    await ctx.close();
  }
}

// partie : 'famille', 'admin', 'vitrine' (téléphone) ou 'tablette'. Rend la liste des problèmes { scene, bouton, probleme }.
async function balayer({ browser, base, partie, progression }) {
  const mod = require(`./${partie}`);
  const tailleDe = (scene) => (Array.isArray(mod.TAILLES) ? mod.TAILLES[0] : mod.TAILLES[(scene.tailles || ['pc'])[0]]);
  const scenes = mod.SCENES.filter((s) => !s.avant);
  // 1. Les boutons de chaque écran, dans l'ordre des scènes.
  const parScene = new Array(scenes.length);
  const rechargements = [];
  let faits = 0;
  const file1 = scenes.map((s, i) => i);
  async function lire() {
    for (let i = file1.shift(); i !== undefined; i = file1.shift()) {
      const { ctx, page, erreurs } = await mod.ouvrir(browser, base, scenes[i], tailleDe(scenes[i]));
      parScene[i] = await page.evaluate(lister, SEL).catch(() => []);
      // Rafraîchir la page (geste courant quand « ça ne marche pas ») : elle revient, sans erreur ni écran vide.
      const avant = erreurs.length;
      try {
        await page.reload();
        await page.waitForTimeout(2000);
        const texte = await page.evaluate(() => document.body.innerText.trim().length);
        if (!texte) rechargements.push({ scene: scenes[i].titre, probleme: 'écran vide après un rafraîchissement' });
        for (const e of erreurs.slice(avant)) rechargements.push({ scene: scenes[i].titre, probleme: `erreur après un rafraîchissement : ${e.slice(0, 140)}` });
      } catch (e) {
        // Écran « pas d'internet » : le navigateur ne peut pas recharger, c'est voulu.
        if (!/ERR_INTERNET_DISCONNECTED/.test(e.message)) rechargements.push({ scene: scenes[i].titre, probleme: `rafraîchissement impossible : ${e.message.split('\n')[0]}` });
      }
      await ctx.close();
      progression(`${partie} : boutons des écrans ${++faits}/${scenes.length}`);
    }
  }
  await Promise.all([lire(), lire(), lire(), lire()]);
  // 2. Chaque bouton une seule fois, sur le premier écran où il apparaît.
  const vus = new Set();
  const file2 = [];
  scenes.forEach((s, i) => { for (const nom of parScene[i] || []) if (!vus.has(nom)) { vus.add(nom); file2.push({ i, nom }); } });
  const n0 = file2.length;
  const problemes = [];
  faits = 0;
  async function toucher() {
    for (let job = file2.shift(); job; job = file2.shift()) {
      const pb = await essayer(mod, browser, base, scenes[job.i], tailleDe(scenes[job.i]), job.nom);
      if (pb) problemes.push({ scene: scenes[job.i].titre, bouton: job.nom, probleme: pb });
      progression(`${partie} : ${++faits}/${n0} boutons touchés`);
    }
  }
  await Promise.all([toucher(), toucher(), toucher(), toucher()]);
  return { total: n0, problemes, rechargements };
}

function rapport(parties, dossier) {
  const lignes = [];
  let soucis = 0;
  for (const { nom, version, total, problemes, rechargements = [] } of parties) {
    soucis += problemes.length + rechargements.length;
    lignes.push(`${nom} (${version}) : ${total} boutons touchés, ${problemes.length} sans effet visible`);
    for (const p of problemes.sort((a, b) => a.scene.localeCompare(b.scene))) lignes.push(`  - ${p.scene} : ${p.bouton} : ${p.probleme}`);
    lignes.push(`${nom} : ${rechargements.length} écran(s) qui reviennent mal après un rafraîchissement`);
    for (const p of rechargements) lignes.push(`  - ${p.scene} : ${p.probleme}`);
  }
  const fichier = path.join(dossier, 'boutons.txt');
  fs.writeFileSync(fichier, lignes.join('\n') + '\n');
  return { fichier, texte: lignes.join('\n'), soucis };
}

module.exports = { balayer, rapport, essayer, lister, SEL };
