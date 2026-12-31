// Droits de la personne connectée à l'admin (21/12, Tanguy : « une personne pour les colis, une pour le stock, une
// pour la compta »). Lus dans son badge (posé par le serveur, functions/droits-admin.js) :
//   - badge d'origine, sans « espaces » : le propriétaire (Tanguy), tout ;
//   - « responsable » : tout, y compris Réglages et les personnes de l'admin ;
//   - sinon une liste d'espaces : exploitation, stock, compta.
// Ici on ne fait que CACHER ce qui ne la concerne pas ; le serveur et les règles de la base refusent de toute façon.

export const ESPACES = ['exploitation', 'stock', 'compta'];
export const NOMS_ESPACES = { exploitation: 'Clients', stock: 'Stocks et envois', compta: 'Comptabilité' };

let droits = { proprietaire: true, responsable: true, espaces: [...ESPACES] };

export function poserDroits(claims) {
  const c = claims || {};
  const proprietaire = c.admin === true && !Array.isArray(c.espaces);
  const responsable = proprietaire || c.responsable === true;
  const espaces = proprietaire || responsable ? [...ESPACES] : ESPACES.filter((e) => (c.espaces || []).includes(e));
  droits = { proprietaire, responsable, espaces };
  return droits;
}

export const mesDroits = () => droits;
export const aEspace = (e) => droits.espaces.includes(e);

export function roleAffiche(d = droits) {
  if (d.proprietaire) return 'Propriétaire';
  if (d.responsable) return 'Responsable';
  return d.espaces.map((e) => NOMS_ESPACES[e]).join(' · ');
}

// Espaces qui ouvrent chaque page (« responsable » : Réglages et outils). Une page absente est ouverte à tous.
const PAGES = {
  commandes: ['exploitation'], clients: ['exploitation'], client: ['exploitation'], statistiques: ['exploitation'],
  envois: ['stock'], colis: ['stock'], stock: ['stock'], sim: ['stock'], accessoire: ['stock'], inventaire: ['stock'],
  tablette: ['stock', 'exploitation'], commande: ['stock', 'exploitation'],
  compta: ['compta'], services: ['compta'], service: ['compta'], depense: ['compta', 'stock'], nouveau: ['compta', 'stock'],
  outils: 'responsable', validation: 'responsable',
};

export function pagePermise(page) {
  const regle = PAGES[page];
  if (!regle) return true;
  if (regle === 'responsable') return droits.responsable;
  return regle.some(aEspace);
}

// Une ligne « À faire » : par son lien (fiche client = Exploitation, matériel = Stock, dépense = Compta), sauf les
// colis (à envoyer, en route, en retour), qui vont à Stock et envois même quand le lien ouvre la commande.
const ESPACE_LIEN = { commande: 'exploitation', client: 'exploitation', clients: 'exploitation', commandes: 'exploitation', statistiques: 'exploitation',
  tablette: 'stock', stock: 'stock', sim: 'stock', accessoire: 'stock', inventaire: 'stock', envois: 'stock', colis: 'stock', depense: 'compta', compta: 'compta', services: 'compta', service: 'compta', nouveau: 'compta' };
export function tachePermise(lien, sorte, texte = '') {
  if (droits.responsable) return true;
  if (/^#clients\/prevenir/.test(lien)) return false; // écrit à toutes les familles : responsables seulement
  if (sorte === 'envoi' || /^#envois/.test(lien) || /\b(colis|étiquette|à envoyer)\b/i.test(texte)) return aEspace('stock');
  const espace = ESPACE_LIEN[(String(lien || '').match(/^#([a-z]+)/) || [])[1]];
  return espace ? aEspace(espace) : false; // « Fonctionnement » : réglages, tâches de la nuit, service d'envoi
}

// Menu et éléments de page marqués data-espace="stock compta" (l'un suffit) ou data-responsable.
export function appliquerDroits(racine = document) {
  racine.querySelectorAll('[data-espace]').forEach((el) => {
    el.hidden = !el.dataset.espace.split(/\s+/).some(aEspace);
  });
  racine.querySelectorAll('[data-responsable]').forEach((el) => { el.hidden = !droits.responsable; });
}
