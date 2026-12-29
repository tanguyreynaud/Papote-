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

/** À la fermeture de la page. vue() : la page à retrouver, ou null (connexion, appel, rien à garder). */
export function garderEcran(vue) {
  addEventListener('pagehide', () => {
    if (ecranGarde()) return; // pas encore démarrée : index.html garde la même image
    try {
      sessionStorage.removeItem(CLE);
      const v = vue();
      if (!v) return;
      const nav = document.getElementById('nav');
      const note = { le: Date.now(), vue: v.id, y: Math.round(scrollY), corps: document.body.className, html: photographier(v) + (nav.hidden ? '' : nav.outerHTML) };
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
  window.__papoteFinEcran?.();
}
