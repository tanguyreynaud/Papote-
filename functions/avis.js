// Avis de familles sur la page d'accueil du site vitrine, gérés depuis l'espace admin.
// Collection avis/{id} : prenom, relation (ex. « petite-fille de Jeanne, 91 ans »), ville, texte,
// note (1 à 5, facultative), visible (booléen), ordre (nombre, croissant), creeLe.
// La page d'accueil (« / ») passe par la fonction accueil : elle prend vitrine/accueil.html et
// remplace <!-- AVIS --> par les avis visibles, pour qu'ils soient dans le HTML (lu par le chat d'aide).
// Seulement de vrais avis de clients.

const MAX_AVIS = 12;

function echapper(t) {
  return String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function etoiles(note) {
  const n = Math.round(Number(note));
  if (!(n >= 1 && n <= 5)) return '';
  return `<p class="avis-note" aria-label="${n} sur 5">${'★'.repeat(n)}${'☆'.repeat(5 - n)}</p>`;
}

// Liste d'avis (données Firestore) -> section HTML, ou '' s'il n'y en a aucun à montrer.
function sectionAvis(liste) {
  const avis = (liste || [])
    .filter((a) => a && a.visible === true && String(a.texte || '').trim() && String(a.prenom || '').trim())
    .sort((a, b) => (Number(a.ordre) || 0) - (Number(b.ordre) || 0))
    .slice(0, MAX_AVIS);
  if (!avis.length) return '';
  const cartes = avis.map((a) => {
    const qui = [a.relation, a.ville].map((x) => String(x || '').trim()).filter(Boolean).map(echapper).join(', ');
    return `<figure class="avis-carte">${etoiles(a.note)}<blockquote>${echapper(String(a.texte).trim())}</blockquote>`
      + `<figcaption><b>${echapper(String(a.prenom).trim())}</b>${qui ? `<span>${qui}</span>` : ''}</figcaption></figure>`;
  }).join('\n');
  return `<section id="avis">
    <div class="wrap">
      <div class="section-head">
        <p class="eyebrow">Avis de familles</p>
        <h2>Ce qu'en disent les familles</h2>
      </div>
      <div class="avis-liste">
${cartes}
      </div>
    </div>
  </section>`;
}

function pageAvecAvis(gabarit, liste) {
  return gabarit.replace('<!-- AVIS -->', sectionAvis(liste));
}

// ---------- Page « Témoignages » (vitrine/temoignages.html, 21/12) ----------
// Mêmes documents avis/{id}, avec trois champs en plus : photo (adresse https d'une image, facultative),
// recueilliLe (date du témoignage : Timestamp, Date ou « AAAA-MM-JJ ») et accord (true : la famille a dit oui
// à la publication). Un témoignage sans accord === true ni date n'est jamais montré (Tanguy, 15/12 : vrais, datés,
// avec accord). Le texte n'est jamais réécrit. Note sur 5 (étoiles) seulement si la famille l'a donnée.
const MAX_TEMOIGNAGES = 30;
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

function dateTemoignage(v) {
  if (v == null || v === '') return null;
  let d = null;
  if (v instanceof Date) d = v;
  else if (typeof v.toDate === 'function') d = v.toDate();
  else if (typeof v === 'string' && /^\d{4}-\d{2}(-\d{2})?$/.test(v)) d = new Date(`${v.length === 7 ? `${v}-01` : v}T12:00:00Z`);
  return d && !Number.isNaN(d.getTime()) ? d : null;
}

function photoSure(v) {
  const t = String(v || '').trim();
  return /^https:\/\/[^\s"'<>]+$/.test(t) ? t : '';
}

function sectionTemoignages(liste) {
  const tous = (liste || []).filter((a) => a && a.retire !== true);
  const temoignages = tous
    .filter((a) => a.visible === true && a.accord === true && dateTemoignage(a.recueilliLe)
      && String(a.texte || '').trim() && String(a.prenom || '').trim())
    .sort((a, b) => (Number(a.ordre) || 0) - (Number(b.ordre) || 0))
    .slice(0, MAX_TEMOIGNAGES);
  // « 4,7/5 · 14 avis » (Tanguy, 21/12, « hyper important ») : moyenne de TOUTES les notes reçues, publiées ou non
  // (une famille qui note sans vouloir être publiée compte quand même), jamais une moyenne des seuls avis choisis.
  const notes = tous.map((a) => Number(a.note)).filter((n) => Number.isInteger(n) && n >= 1 && n <= 5);
  if (!temoignages.length && !notes.length) return '';
  const cartes = temoignages.map((a) => {
    const d = dateTemoignage(a.recueilliLe);
    const qui = [a.relation, a.ville].map((x) => String(x || '').trim()).filter(Boolean).map(echapper).join(' · ');
    const photo = photoSure(a.photo);
    return `    <figure class="temoignage"><div class="qui">${photo ? `<img src="${echapper(photo)}" alt="" width="58" height="58" loading="lazy">` : ''}`
      + `<div><b>${echapper(String(a.prenom).trim())}</b>${qui ? `<span>${qui}</span>` : ''}</div></div>`
      + etoiles(a.note)
      + `<blockquote>« ${echapper(String(a.texte).trim())} »</blockquote>`
      + `<time datetime="${d.toISOString().slice(0, 10)}">Témoignage recueilli en ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}</time></figure>`;
  }).join('\n');
  const moyenne = notes.length ? (Math.round((notes.reduce((x, y) => x + y, 0) / notes.length) * 10) / 10) : 0;
  const resume = notes.length
    ? `  <div class="resume-avis"><p class="resume-note"><b>${String(moyenne).replace('.', ',')}</b>/5</p>`
      + `<div><p class="resume-etoiles" aria-hidden="true">${'★'.repeat(Math.round(moyenne))}${'☆'.repeat(5 - Math.round(moyenne))}</p>`
      + `<p class="resume-nombre">${notes.length} avis de familles</p></div></div>\n`
      + `  <p class="resume-detail">Moyenne de toutes les notes données par les familles, publiées ou non.</p>\n`
    : '';
  return `${resume}${cartes ? `  <div class="temoignages">\n${cartes}\n  </div>` : ''}`;
}

// Le gabarit garde son bloc « Les premiers témoignages arrivent bientôt » entre les deux marqueurs : remplacé dès qu'il y a un témoignage.
function pageAvecTemoignages(gabarit, liste) {
  const section = sectionTemoignages(liste);
  if (!section) return gabarit;
  return gabarit.replace(/<!-- TEMOIGNAGES[\s\S]*?<!-- \/TEMOIGNAGES -->/, section);
}

module.exports = { sectionAvis, pageAvecAvis, MAX_AVIS, sectionTemoignages, pageAvecTemoignages, dateTemoignage };
