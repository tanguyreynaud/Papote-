// Page rechargée (F5, tirer vers le bas, nouvelle version) : Papote reste sur la même page et la rafraîchit, au lieu de
// repasser par le grand écran à l'icône puis par l'accueil (Tanguy, 29/12 : « ça devrait simplement donner l'impression
// que la page en question se rafraîchit »). Une vraie ouverture ou une connexion garde l'écran de démarrage.
//
// En partant, l'image de la page (son HTML, sans les champs) est notée dans sessionStorage : cet onglet seulement,
// relue et effacée tout de suite au rechargement (index.html), jamais gardée ni envoyée. Elle est montrée, inerte, avec
// une fine barre en haut, pendant que l'appli démarre dessous ; puis elle s'efface sur la vraie page.
const CLE = 'papote.ecran';
const TAILLE_MAX = 2_500_000;
const PRET_MAX_MS = 2500;

/** L'image d'un `blob:` meurt avec la page : redessinée en petit. Rien de lisible : une case vide de la même taille. */
function imageGardee(img) {
  try {
    const { offsetWidth: l, offsetHeight: h } = img;
    const c = document.createElement('canvas');
    const f = Math.max(l / img.naturalWidth, h / img.naturalHeight);
    c.width = l; c.height = h;
    c.getContext('2d').drawImage(img, (l - img.naturalWidth * f) / 2, (h - img.naturalHeight * f) / 2, img.naturalWidth * f, img.naturalHeight * f);
    return c.toDataURL('image/jpeg', 0.7);
  } catch (e) { return ''; }
}

function photographier(vue) {
  const copie = vue.cloneNode(true);
  const vrais = vue.querySelectorAll('img');
  copie.querySelectorAll('img').forEach((im, i) => {
    const vrai = vrais[i];
    const r = vrai.getBoundingClientRect();
    im.removeAttribute('loading');
    if (r.width && (r.bottom < -200 || r.top > innerHeight + 200)) { // hors de l'écran : sa place, sans l'image
      im.removeAttribute('src');
      im.style.width = `${vrai.offsetWidth}px`;
      im.style.height = `${vrai.offsetHeight}px`;
    } else if (/^blob:/.test(vrai.currentSrc || vrai.src)) im.src = imageGardee(vrai) || 'data:,';
  });
  // Rien de ce qui est tapé n'est noté (mot de passe du Wi-Fi, code) : seulement les interrupteurs, pour ne pas les voir bouger.
  const champs = vue.querySelectorAll('input');
  copie.querySelectorAll('input').forEach((c, i) => {
    c.removeAttribute('value');
    c.toggleAttribute('checked', champs[i].checked);
  });
  copie.querySelectorAll('script, iframe, audio, source').forEach((x) => x.remove());
  copie.querySelectorAll('video').forEach((v) => v.removeAttribute('src'));
  return copie.outerHTML;
}

/**
 * Les polices voyagent avec l'image : redemandées, même au téléphone, elles arrivaient une image trop tard, et le texte déjà
 * à l'écran changeait de forme un instant (Tanguy, 29/12). Lues une fois, au calme, dans la copie du téléphone.
 */
let polices = null; // { fichiers: { adresse: octets }, faces: [{ nom, graisse, lettres, fichier }] }
async function lirePolices() {
  const faces = [];
  for (const feuille of document.styleSheets) {
    let regles;
    try { regles = feuille.cssRules; } catch (e) { continue; /* feuille d'un autre site */ }
    for (const r of regles) {
      const url = r instanceof CSSFontFaceRule && /url\(["']?([^"')]+)/.exec(r.style.getPropertyValue('src'))?.[1];
      if (!url) continue;
      const v = (n) => r.style.getPropertyValue(n);
      faces.push({ nom: v('font-family').replace(/["']/g, ''), graisse: v('font-weight') || 'normal', lettres: v('unicode-range') || 'U+0-10FFFF',
        fichier: new URL(url, feuille.href || document.baseURI).href });
    }
  }
  // Page quittée au milieu : la lecture est arrêtée par nous. Coupée par Safari (juste après beforeunload, avant pagehide),
  // elle était notée comme une erreur.
  const arret = new AbortController();
  for (const depart of ['beforeunload', 'pagehide']) addEventListener(depart, () => arret.abort(), { once: true, signal: arret.signal });
  const fichiers = {};
  await Promise.all([...new Set(faces.map((f) => f.fichier))].map(async (url) => {
    const rep = await fetch(url, { signal: arret.signal });
    if (!rep.ok) throw new Error(`police ${rep.status}`);
    const octets = new Uint8Array(await rep.arrayBuffer());
    let texte = '';
    for (let i = 0; i < octets.length; i += 8192) texte += String.fromCharCode(...octets.subarray(i, i + 8192));
    fichiers[url] = btoa(texte);
  }));
  arret.abort(); // fini : plus rien à surveiller
  polices = { fichiers, faces };
}

const envois = (vue) => [...vue.querySelectorAll('li[data-post]')].map((li) => li.dataset.post);

/**
 * Photo ou vidéo arrivée pendant le rechargement : elle vient en fondu et les autres descendent, comme quand elle arrive
 * en direct. Sans ça, l'ancienne se mélangeait un instant à la nouvelle. Rend false s'il n'y a rien de nouveau en haut.
 */
function faireDeLaPlace(vue, avant) {
  if (!avant?.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const lignes = [...vue.querySelectorAll('li[data-post]')];
  const n = lignes.findIndex((li) => avant.includes(li.dataset.post));
  if (n < 1 || !lignes[0].animate) return false;
  const dy = lignes[0].getBoundingClientRect().top - lignes[n].getBoundingClientRect().top;
  lignes.forEach((li, i) => {
    if (i < n) li.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
    else li.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2, .7, .2, 1)' });
  });
  return true;
}

/** À la fermeture de la page. vue() : la page à retrouver, ou null (connexion, appel, rien à garder). */
export function garderEcran(vue) {
  polices = ecranGarde()?.polices || null;
  if (!polices) setTimeout(() => { lirePolices().catch(() => { /* sans elles : le texte change un instant de forme, rien de plus */ }); }, 1000);
  addEventListener('pagehide', () => {
    if (ecranGarde()) return; // pas encore démarrée : index.html garde la même image
    try {
      sessionStorage.removeItem(CLE);
      const v = vue();
      if (!v) return;
      const nav = document.getElementById('nav');
      const date = ['il-mois', 'il-jour'].map((id) => document.getElementById(id)?.textContent || ''); // le dessin de « Rappels »
      const note = { le: Date.now(), date, vue: v.id, y: Math.round(scrollY), corps: document.body.className, polices, envois: envois(v), html: photographier(v) + (nav.hidden ? '' : nav.outerHTML) };
      if (note.html.length > TAILLE_MAX) note.html = '';
      sessionStorage.setItem(CLE, JSON.stringify(note));
    } catch (e) { /* mémoire pleine ou refusée : l'écran de démarrage habituel */ }
  });
}

/** L'écran noté avant ce rechargement, ou null à une vraie ouverture. */
export const ecranGarde = () => window.__papoteEcran || null;

/** La vraie page est là : on attend que sa liste et ses images soient posées, puis l'image s'efface dessus. */
export async function rendreEcran(vue) {
  const e = ecranGarde();
  if (!e || window.__papoteCoupe) return; // sans réseau : la page d'avant reste, avec « Pas de connexion » (index.html)
  window.__papoteEcran = null;
  const debut = performance.now();
  const meme = vue?.id === e.vue;
  const pret = () => !vue.classList.contains('liste-attend') && !vue.querySelector('.charge:not([hidden])') && !vue.style.opacity
    && [...vue.querySelectorAll('img')].every((im) => im.complete || !im.offsetWidth || im.getBoundingClientRect().top > innerHeight);
  while (meme && performance.now() - debut < PRET_MAX_MS) {
    await new Promise((ok) => { setTimeout(ok, 50); });
    if (pret()) break;
  }
  // La vraie page n'arrive pas en fondu cette fois : elle est déjà à l'écran, à l'œil. Pareil pour la barre du bas.
  if (meme) for (const el of [vue, document.getElementById('nav')]) el.classList.remove('entre');
  if (meme && !vue.hidden && e.y) scrollTo(0, e.y);
  window.__papoteFinEcran?.(() => meme && faireDeLaPlace(vue, e.envois));
}
