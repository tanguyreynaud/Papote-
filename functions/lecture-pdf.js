// Quelles pages d'un PDF lire, et comment séparer plusieurs factures (Tanguy, 24/12 : « si un PDF est divisé en 5 pages
// car 5 factures ? »). Avant, tout PDF de plus de 2 pages était écarté, et 2 factures dans un PDF n'en faisaient qu'une.
//   PREMIERES_PAGES pages ou moins : lu d'un coup.
//   Plus long : les premières pages d'abord ; la suite seulement si elles sont une facture, jusqu'à MAX_PAGES_LUES.
//   Plusieurs factures : chacune a son petit PDF, lu et rangé à part.
// Coût : ~3 000 jetons par page. Un e-mail Sosh et ses 5 longs PDF en avait coûté 330 000 le 5/11, d'où MAX_PAGES_MAIL.
const PREMIERES_PAGES = 4;
const MAX_PAGES_LUES = 20;
const MAX_PAGES_MAIL = 60;

// Document pdf-lib, ou null : PDF abîmé, ou protégé (on ne sait pas en extraire des pages lisibles).
async function ouvrir(contenu) {
  try {
    const doc = await require('pdf-lib').PDFDocument.load(contenu, { updateMetadata: false });
    return doc.getPageCount() ? doc : null;
  } catch {
    return null;
  }
}

// Pages debut à fin (à partir de 1) dans un PDF à part.
async function extraire(doc, debut, fin) {
  const copie = await require('pdf-lib').PDFDocument.create();
  const pages = await copie.copyPages(doc, Array.from({ length: fin - debut + 1 }, (_, i) => debut - 1 + i));
  for (const p of pages) copie.addPage(p);
  return Buffer.from(await copie.save());
}

// Factures annoncées par la lecture → { parties: [{ debut, fin }] }, ou { melees: true } quand on ne peut pas couper
// (deux factures sur une même page, pages fausses). Une seule facture : {}.
function decoupage(factures, pages) {
  const liste = (factures || []).slice().sort((a, b) => a.debut - b.debut);
  if (liste.length < 2) return {};
  const juste = liste.every((x, i) => Number.isInteger(x.debut) && Number.isInteger(x.fin) && x.debut >= 1 && x.fin >= x.debut && x.fin <= pages
    && (i === 0 || x.debut > liste[i - 1].fin));
  return juste ? { parties: liste.map(({ debut, fin }) => ({ debut, fin })) } : { melees: true };
}

// lire(contenu, note) → lecture (gestion.js, lireDocument) ; compter : nombre de pages quand pdf-lib n'ouvre pas le PDF.
// budget { pages } : pages encore permises, baissé à chaque lecture. force : « Ranger quand même », rien n'est écarté.
// seule : facture déjà séparée des autres ou choisie à la main, lue d'un coup et jamais recoupée.
// Rend { r } (une facture, ou « pas une facture »), { parties } ou { aTrier: raison, r? } (rien à ranger tout seul).
async function lirePdf(contenu, { lire, compter = () => null, budget = { pages: Infinity }, force = false, seule = false }) {
  const doc = await ouvrir(contenu);
  const pages = doc ? doc.getPageCount() : compter(contenu);
  const prendre = (n) => { if (budget.pages < n) return false; budget.pages -= n; return true; };
  const TROP = { aTrier: 'trop de pages dans cet e-mail pour tout lire' };
  const conclure = (r, lues) => {
    if (!r.facture || seule) return { r };
    const { parties, melees } = decoupage(r.factures, lues);
    if (parties && doc) return { parties };
    if ((melees || parties) && !force) return { aTrier: 'plusieurs factures qu\'il ne sait pas séparer', r };
    if (melees || parties) r.remarque = ['Ce PDF semble contenir plusieurs factures : une seule est enregistrée.', r.remarque].filter(Boolean).join(' ').slice(0, 300);
    return { r };
  };
  if (!pages || pages <= PREMIERES_PAGES) {
    if (!prendre(pages || 1)) return TROP;
    return conclure(await lire(contenu, null), pages || 1);
  }
  if (!doc) {
    // Protégé : on ne peut pas en lire seulement le début.
    if (!force && !seule) return { aTrier: `${pages} pages, protégé contre la lecture` };
    if (pages > MAX_PAGES_LUES) return { aTrier: `${pages} pages, trop long pour être lu` };
    return conclure(await lire(contenu, null), pages);
  }
  const lues = Math.min(pages, MAX_PAGES_LUES);
  if (seule && !prendre(lues)) return TROP;
  if (!force && !seule) {
    if (!prendre(PREMIERES_PAGES)) return TROP;
    const debut = await lire(await extraire(doc, 1, PREMIERES_PAGES), `Extrait : pages 1 à ${PREMIERES_PAGES} d'un document de ${pages} pages. Le total peut être plus loin.`);
    // Inutile de payer la suite d'un document qui n'est pas une facture, ou pas pour Papote.
    if (!debut.facture || !debut.pourPapote) return { r: debut };
    if (pages > MAX_PAGES_LUES) return { aTrier: `${pages} pages, trop long pour être lu en entier`, r: debut };
    if (!prendre(lues)) return { ...TROP, r: debut };
  }
  const r = await lire(lues < pages ? await extraire(doc, 1, lues) : contenu, lues < pages ? `Extrait : pages 1 à ${lues} d'un document de ${pages} pages.` : null);
  if (lues < pages) r.remarque = [`Seules les ${lues} premières pages sur ${pages} ont été lues.`, r.remarque].filter(Boolean).join(' ').slice(0, 300);
  return conclure(r, lues);
}

module.exports = { lirePdf, decoupage, ouvrir, extraire, PREMIERES_PAGES, MAX_PAGES_LUES, MAX_PAGES_MAIL };
