// « Combien de chaque article ? » (Tanguy, 23/12) : la même liste − n + pour l'envoi d'un colis, un remplacement et un
// retour. Les articles prévus d'abord, les autres derrière « Autre article ».
const el = (tag, attrs = {}, ...enfants) => {
  const e = Object.assign(document.createElement(tag), attrs);
  e.append(...enfants.filter((x) => x != null));
  return e;
};

// Prévu dans un colis d'après sa fiche : { id → nombre }.
export const prevusParColis = (articles, formule = null) => Object.fromEntries(articles
  .filter((a) => a.parEnvoi === 'tous' || (formule && a.parEnvoi === formule)).map((a) => [a.id, a.parColis || 1]));
export const quantitesEnClair = (articles, valeurs) => articles.filter((a) => (valeurs || {})[a.id] > 0)
  .map((a) => (valeurs[a.id] > 1 ? `${valeurs[a.id]} × ${a.nom}` : a.nom));

// valeurs : { id → nombre }, modifié sur place ; changer() après chaque appui.
export function listeQuantites(articles, valeurs, changer = () => {}) {
  const zone = el('div', { className: 'quantites' });
  const ligne = (a) => {
    const nombre = el('strong', { ariaLive: 'polite' });
    const stock = el('small', {});
    const bouton = (texte, nom, pas) => el('button', { type: 'button', ariaLabel: `${a.nom} : ${nom}`, onclick: () => {
      valeurs[a.id] = Math.min(100, Math.max(0, (valeurs[a.id] || 0) + pas));
      maj();
      changer();
    } }, texte);
    const moins = bouton('−', 'un de moins', -1);
    const maj = () => {
      const n = valeurs[a.id] || 0;
      nombre.textContent = String(n);
      moins.disabled = !n;
      const court = n > (a.quantite || 0) && !a.sansStock;
      stock.textContent = a.sansStock ? '' : `${a.quantite || 0} en stock`;
      stock.className = court ? 'texte-ko' : 'muted';
    };
    maj();
    return el('div', { className: 'quantite-ligne' }, el('span', {}, el('span', {}, a.nom), stock), moins, nombre, bouton('+', 'un de plus', 1));
  };
  const prevus = articles.filter((a) => a.id in valeurs);
  const autres = articles.filter((a) => !(a.id in valeurs));
  zone.append(...prevus.map(ligne));
  if (autres.length) {
    const plus = el('button', { type: 'button', className: 'link', onclick: () => plus.replaceWith(...autres.map(ligne)) }, prevus.length ? 'Autre article' : 'Ajouter un article');
    zone.append(plus);
  }
  return zone;
}
