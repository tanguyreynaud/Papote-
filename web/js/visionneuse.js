// Visionneuse de documents de l'admin (Tanguy 29/12 : « un PDF devrait pouvoir s'afficher dans l'app admin, pour
// éviter de quitter et revenir »). Factures, confirmations, étiquettes : ouverts dans une fenêtre de la page, avec
// Télécharger, Imprimer et Fermer. Chrome sur Android n'affiche pas un PDF dans une page : chaque page est dessinée
// par pdf.js (web/vendor/pdfjs), chargé seulement à la première ouverture.

const VENDOR = new URL('../vendor/pdfjs/', import.meta.url).href;
let pdfjs = null;
let ratesPdfjs = 0; // Chrome garde l'échec d'un module : « Réessayer » le redemande sous une autre adresse, sinon il échoue toujours
async function chargerPdfjs() {
  if (!pdfjs) {
    pdfjs = import(`${VENDOR}pdf.min.mjs${ratesPdfjs ? `?essai=${ratesPdfjs}` : ''}`).then((m) => {
      m.GlobalWorkerOptions.workerSrc = `${VENDOR}pdf.worker.min.mjs`;
      return m;
    });
    pdfjs.catch(() => { pdfjs = null; ratesPdfjs += 1; });
  }
  return pdfjs;
}

function el(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const x of enfants.flat()) if (x != null && x !== false) e.append(x instanceof Node ? x : document.createTextNode(String(x)));
  return e;
}

const estPdf = (type, nom) => /pdf/i.test(type || '') || /\.pdf$/i.test(nom || '');
const estImage = (type, nom) => /^image\//i.test(type || '') || /\.(png|jpe?g|webp|gif|heic)$/i.test(nom || '');
// Sur ordinateur, l'impression d'un PDF passe par le navigateur (taille exacte, utile pour une étiquette) ;
// au téléphone, par les pages dessinées.
const surOrdinateur = () => matchMedia('(hover: hover) and (pointer: fine)').matches;

// Dessine chaque page du PDF à la largeur de la fenêtre (net sur écran haute définition).
async function dessinerPdf(octets, zone, largeur) {
  const m = await chargerPdfjs();
  const doc = await m.getDocument({ data: octets.slice(), standardFontDataUrl: `${VENDOR}standard_fonts/`, isEvalSupported: false }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n += 1) {
    const page = await doc.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const echelle = Math.min(3, (largeur / base.width) * (window.devicePixelRatio || 1));
    const vue = page.getViewport({ scale: echelle });
    const toile = el('canvas', { class: 'visionneuse-page', 'aria-label': `Page ${n} sur ${doc.numPages}` });
    toile.width = Math.floor(vue.width);
    toile.height = Math.floor(vue.height);
    toile.style.aspectRatio = `${vue.width} / ${vue.height}`;
    zone.append(toile);
    await page.render({ canvasContext: toile.getContext('2d'), viewport: vue }).promise;
    pages.push(toile);
  }
  return pages;
}

// Imprime seulement le document : sur ordinateur le PDF lui-même, sinon les pages dessinées.
function imprimer({ url, pdf, pages, image }) {
  if (pdf && surOrdinateur()) {
    const cadre = el('iframe', { class: 'visionneuse-impression-cadre', src: url, title: 'Impression' });
    cadre.addEventListener('load', () => {
      try { cadre.contentWindow.focus(); cadre.contentWindow.print(); } catch (e) { window.open(url, '_blank', 'noopener'); }
      setTimeout(() => cadre.remove(), 60_000);
    });
    document.body.append(cadre);
    return;
  }
  const bloc = el('div', { class: 'visionneuse-impression' },
    ...(image ? [el('img', { src: url, alt: '' })] : pages.map((p) => el('img', { src: p.toDataURL('image/png'), alt: '' }))));
  document.body.append(bloc);
  document.documentElement.classList.add('impression-document');
  const fini = () => { bloc.remove(); document.documentElement.classList.remove('impression-document'); removeEventListener('afterprint', fini); };
  addEventListener('afterprint', fini);
  setTimeout(() => { window.print(); setTimeout(fini, 1000); }, 50);
}

// Ouvre la visionneuse. source : { nom, type, octets (Uint8Array) } ou { nom, url } (l'adresse est lue ici).
// Rend une promesse résolue à la fermeture.
export async function voirDocument(source) {
  const nom = source.nom || 'Document';
  const corps = el('div', { class: 'visionneuse-corps' }, el('p', { class: 'visionneuse-attente muted' }, el('span', { class: 'roue-attente', 'aria-hidden': 'true' }), 'Ouverture…'));
  const telecharger = el('a', { class: 'secondary small-btn visionneuse-bouton', download: nom, hidden: true }, 'Télécharger');
  const imprimerB = el('button', { type: 'button', class: 'secondary small-btn visionneuse-bouton', disabled: true }, 'Imprimer');
  const fermer = el('button', { type: 'button', class: 'visionneuse-fermer', 'aria-label': 'Fermer' }, '×');
  const fenetre = el('dialog', { class: 'visionneuse', 'aria-label': nom },
    el('div', { class: 'visionneuse-tete' }, el('strong', { class: 'visionneuse-nom', title: nom }, nom), telecharger, imprimerB, fermer),
    corps);
  document.body.append(fenetre);
  fenetre.showModal();
  let url = null;
  const fin = new Promise((ok) => fenetre.addEventListener('close', () => {
    fenetre.remove();
    if (url) setTimeout(() => URL.revokeObjectURL(url), 60_000);
    ok();
  }));
  fermer.addEventListener('click', () => fenetre.close());
  const attente0 = corps.firstChild;
  const ouvrir = async () => { try {
    let { octets, type } = source;
    if (!octets) {
      // Serveur muet : on le dit après 15 s, au lieu de tourner sans fin.
      const arret = new AbortController();
      const muet = setTimeout(() => arret.abort(), 15_000);
      const r = await fetch(source.url, { signal: arret.signal }).finally(() => clearTimeout(muet));
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      type = type || r.headers.get('content-type') || '';
      octets = new Uint8Array(await r.arrayBuffer());
    }
    url = URL.createObjectURL(new Blob([octets], { type: type || (estPdf(type, nom) ? 'application/pdf' : '') }));
    telecharger.href = url;
    telecharger.hidden = false;
    const largeur = Math.min(900, fenetre.clientWidth - 24);
    let pages = [];
    const image = estImage(type, nom) && !estPdf(type, nom);
    if (image) {
      corps.replaceChildren(el('img', { class: 'visionneuse-image', src: url, alt: nom }));
    } else if (estPdf(type, nom)) {
      const zone = el('div', { class: 'visionneuse-pages' });
      const attente = corps.firstChild;
      corps.append(zone);
      pages = await dessinerPdf(octets, zone, largeur);
      attente.remove();
    } else {
      corps.replaceChildren(el('p', { class: 'muted' }, 'Ce fichier ne s\'affiche pas ici : téléchargez-le.'));
    }
    imprimerB.disabled = !image && !pages.length;
    imprimerB.addEventListener('click', () => imprimer({ url, pdf: estPdf(type, nom), pages, image }));
  } catch (e) {
    const encore = el('button', { type: 'button', class: 'secondary visionneuse-ailleurs' }, 'Réessayer');
    encore.addEventListener('click', () => { corps.replaceChildren(attente0); ouvrir(); });
    corps.replaceChildren(el('p', { class: 'error' }, 'Le document n\'a pas pu s\'ouvrir ici. Vérifiez la connexion.'), encore,
      ...(source.url ? [el('a', { class: 'secondary visionneuse-ailleurs', href: source.url, target: '_blank', rel: 'noopener' }, 'L\'ouvrir dans un nouvel onglet')] : []));
  } };
  await ouvrir();
  return fin;
}
