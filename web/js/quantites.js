// « Combien de chaque article ? » (Tanguy, 23/12) : la même liste − n + pour l'envoi d'un colis, un remplacement et un
// retour. Les articles prévus d'abord, les autres derrière « Autre article ».
const el = (tag, attrs = {}, ...enfants) => {
  const e = Object.assign(document.createElement(tag), attrs);
  e.append(...enfants.filter((x) => x != null));
  return e;
};

// Prévu dans un colis d'après sa fiche : { id → nombre }. Obligatoire : la quantité de la fiche ; en option (Tanguy,
// 24/12) : 0, affiché quand même pour y penser.
// poses { id → … } : déjà collé sur cette tablette (verre trempé, 29/12), donc 0, à remettre seulement s'il est abîmé.
export const prevusParColis = (articles, formule = null, poses = null) => Object.fromEntries(articles
  .filter((a) => a.parEnvoi === 'option' || obligatoire(a, formule)).map((a) => [a.id, a.parEnvoi === 'option' || (poses || {})[a.id] ? 0 : a.parColis || 1]));
export const obligatoire = (a, formule) => a.parEnvoi === 'tous' || !!(formule && a.parEnvoi === formule);
// Articles obligatoires qu'on a mis à 0 : le colis ne peut pas partir sans eux.
export const oublies = (articles, valeurs, formule, poses = null) => articles.filter((a) => obligatoire(a, formule) && !(poses || {})[a.id] && !((valeurs || {})[a.id] > 0)).map((a) => a.nom);
// Ce que chaque article devient, déduit de la tablette avec laquelle il est parti (Tanguy, 24/12) : rien à saisir.
// aller / retour : dans un colis ; clients : chez eux ; jetes : cassés, jetés ou perdus depuis le début.
export function lieux(a, { stock = [], commandes = [] }) {
  const l = { nous: a.quantite || 0, aller: 0, retour: 0, clients: 0, jetes: a.jetes || 0 };
  for (const t of stock) {
    const n = ((t.articlesPartis || []).find((x) => x.id === a.id) || {}).n || 0;
    if (!n) continue;
    if (t.etat === 'envoyee') l.aller += n;
    else if (rentre(t, commandes)) l.retour += n;
    else if (['chez-client', 'en-retour'].includes(t.etat)) l.clients += n;
  }
  l.transit = l.aller + l.retour;
  return l;
}
// Le client a remis son colis de retour au transporteur. Une tablette en panne ou cassée revient seule : ce qui était
// parti avec elle reste chez le client.
function rentre(t, commandes) {
  if (t.etat === 'en-retour') return !t.remplaceePour;
  const c = t.etat === 'chez-client' && commandes.find((x) => x.id === t.commande);
  const r = c && c.restitution && c.restitution.statut !== 'annulee' && c.etiquettes && c.etiquettes.retour;
  return !!(r && (r.livre || (r.etape && !/^(ready to send|announced)/i.test(r.etape))));
}
export const quantitesEnClair = (articles, valeurs) => articles.filter((a) => (valeurs || {})[a.id] > 0)
  .map((a) => (valeurs[a.id] > 1 ? `${valeurs[a.id]} × ${a.nom}` : a.nom));

// valeurs : { id → nombre }, modifié sur place ; changer() après chaque appui.
// coches : { id → true } (« Le colis », Tanguy 24/12) : une case par article à cocher en le mettant dans le carton,
// obligatoire tant que sa quantité n'est pas 0 (input.pc-requis).
export function listeQuantites(articles, valeurs, changer = () => {}, { coches = null } = {}) {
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
    const coche = coches ? el('input', { type: 'checkbox', className: 'pc-coche', checked: !!coches[a.id], ariaLabel: `${a.nom} : dans le carton`,
      onchange: () => { coches[a.id] = coche.checked; changer(); } }) : null;
    const maj = () => {
      const n = valeurs[a.id] || 0;
      nombre.textContent = String(n);
      moins.disabled = !n;
      if (coche) { coche.classList.toggle('pc-requis', n > 0); coche.disabled = !n; if (!n) { coche.checked = false; coches[a.id] = false; } }
      const court = n > (a.quantite || 0) && !a.sansStock;
      stock.textContent = a.sansStock ? '' : a.pose && !n ? 'déjà sur la tablette' : `${a.quantite || 0} en stock`;
      stock.className = court ? 'texte-ko' : 'muted';
    };
    maj();
    // La case reste en face du nom (première ligne), le stock en petit dessous.
    return el('div', { className: `quantite-ligne${coche ? ' avec-coche' : ''}` },
      el('span', {}, coche ? el('span', { className: 'quantite-nom' }, coche, el('span', {}, a.nom)) : el('span', {}, a.nom), stock), moins, nombre, bouton('+', 'un de plus', 1));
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
