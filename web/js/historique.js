// « Changements faits dans l'admin » au bas d'une fiche de l'admin (carte SIM, tablette, commande, famille, achat,
// accessoire) : qui a changé quoi, avant → après, et quand (Tanguy 09/12). Écrit par le serveur seulement
// (functions/historique-admin.js), lu ici par gestionHistorique { action: 'lire' }. Replié par défaut, lu à l'ouverture.
import { appeler, messageErreur } from './gestion-api.js';

// Libellés lisibles des informations d'une fiche. Une information sans libellé : « Autre détail ».
const CHAMPS = {
  // Carte SIM
  numero: 'Numéro', operateur: 'Opérateur', iccid: 'ICCID', go: 'Forfait (Go par mois)', prix: 'Prix par mois', prixApres: 'Prix après la promo',
  finPromo: 'Fin de la promo', statut: 'Statut', tablette: 'Tablette', activation: 'Activée le', activerAvant: 'À activer avant',
  jourRenouvellement: 'Jour de renouvellement', prochaineRecharge: 'Fin du pass', dureeForfait: 'Durée du pass', renouvellementAuto: 'Renouvellement automatique',
  client: 'Identifiant client', cb: 'Carte bancaire', cbExp: 'Expiration de la carte', note: 'Note', notes: 'Notes', depense: 'Achat', depenses: 'Achats',
  blocages: 'Blocages chez l\'opérateur', horsForfaitBloque: 'Hors-forfait bloqué',
  // Tablette
  etat: 'État', commande: 'Commande', ref: 'Numéro Papote', modele: 'Modèle', serieAndroid: 'N° de série Android', simId: 'Carte SIM', sim: 'Carte SIM',
  simOperateur: 'Opérateur de la carte', simCout: 'Coût de la carte', enVente: 'En vente sur le site', horsCriteres: 'Hors critères', accessoires: 'Accessoires',
  fid: 'Famille', preparee: 'Préparée le', prixAchat: 'Prix d\'achat', acheteeLe: 'Achetée le', fournisseur: 'Vendeur', commentaire: 'Commentaire', service: 'Service', paiement: 'Se paie', gratuit: 'Gratuit, sans facture',
  // Commande
  expedition: 'Envoi', suivi: 'Suivi du colis', remise: 'Remise', restitution: 'Retour du matériel', resiliationLe: 'Arrêt de l\'abonnement',
  abonnement: 'Abonnement', pause: 'Pause', moisRembourses: 'Mois remboursés', couvertureVueLe: 'Couverture 4G vérifiée le', offerte: 'Offerte',
  etiquette: 'Étiquette', etiquetteRetour: 'Étiquette de retour', email: 'E-mail', nom: 'Nom', telephone: 'Téléphone',
  // Famille
  name: 'Nom', proche: 'Proche', admins: 'Responsables', createdBy: 'Propriétaire',
  // Achat, accessoire, réglages
  date: 'Date', montant: 'Montant', tva: 'dont TVA', categorie: 'Catégorie', verifiee: 'Vérifiée', quantite: 'En stock', seuil: 'Alerte sous', lien: 'Page d\'achat', lienTablette: 'Page d\'achat des tablettes', lienSim: 'Page d\'achat des cartes SIM',
  parEnvoi: 'Dans un colis', parColis: 'Par colis', colle: 'Reste collé sur la tablette', rayon: 'Catégorie', attendus: 'Commandés', problemes: 'Problèmes', attendreJusqua: 'Rappel de livraison', livraisonPrevue: 'Livraison prévue', retour: 'Au retour', masquees: 'Alertes masquées',
};

// Le geste : « fonction/action » (ou « fonction ») → phrase.
const GESTES = {
  'gestionSim/modifier': 'Carte SIM modifiée', 'gestionSim/ajouter': 'Carte SIM ajoutée', 'gestionSim/supprimer': 'Carte SIM supprimée', 'gestionSim/recharger': 'Recharge notée',
  'gestionStock/modifier': 'Tablette modifiée', 'gestionStock/ajouter': 'Tablette ajoutée', 'gestionStock/recue': 'Tablette reçue', 'gestionStock/supprimer': 'Tablette supprimée',
  'gestionStock/remplacer': 'Élément du kit remplacé', 'gestionStock/detacherAchat': 'Achat détaché', 'gestionStock/simOrdre': 'Ordre envoyé à la tablette',
  'gestionStock/simNumero': 'Numéro d\'essai noté',
  'gestionCommande/rembourserMois': 'Un mois remboursé', 'gestionCommande/rembourserPanne': 'Jours de panne remboursés', 'gestionCommande/panneNon': 'Jours de panne pas remboursés', 'gestionCommande/plusDeTemps': 'Plus de temps pour rendre le matériel',
  'gestionCommande/retourEnMain': 'Façon de rendre le matériel changée', 'gestionCommande/couvertureVue': 'Couverture 4G notée',
  gestionAnnulerCommande: 'Commande annulée', gestionEtiquette: 'Étiquette créée', gestionAnnulerEtiquette: 'Étiquette annulée',
  gestionRenvoyerCode: 'Code renvoyé au client', gestionCommandeOfferte: 'Commande offerte créée',
  'gestionParcours/lier': 'Tablette rattachée', 'gestionParcours/recu': 'Colis reçu par le client',
  gestionFamilleOfferte: 'Famille offerte (ou plus offerte)', gestionSupprimerFamille: 'Famille supprimée', gestionCodeRemplacement: 'Code de remplacement créé',
  gestionReglages: 'Réglages changés',
  tabletteEnvoyee: 'Colis déposé ou tablette remise', tabletteRendue: 'Matériel reçu', resilierAbonnement: 'Abonnement arrêté', annulerResiliation: 'Abonnement repris',
  pauseHospitalisation: 'Hospitalisation notée', retracter: 'Commande annulée (rétractation)',
  'gestionAccessoire/ajouter': 'Accessoire ajouté', 'gestionAccessoire/modifier': 'Accessoire modifié', 'gestionAccessoire/entree': 'Livraison ajoutée au stock',
  'gestionAccessoire/inventaire': 'Inventaire fait', 'gestionAccessoire/mouvement': 'Entrée ou sortie notée', 'gestionAccessoire/oublier': 'Commande plus attendue', 'gestionParcours/colis': 'Colis reçu', 'gestionParcours/probleme': 'Problème signalé', 'gestionParcours/attendre': 'Livraison attendue 7 jours de plus', 'gestionParcours/fini': 'Problème réglé',
  'gestionAccessoire/supprimer': 'Accessoire supprimé',
  gestionChangerPayeur: 'Payeur changé', 'gestionCartePayeur/renvoyer': 'Demande de carte renvoyée au payeur', 'gestionCartePayeur/deja': 'Carte du payeur : c\'est déjà la sienne',
  'gestionDepense/ajouter': 'Achat ajouté', 'gestionDepense/modifier': 'Achat modifié', 'gestionDepense/verifier': 'Achat vérifié',
  'gestionLireFacture/ajouter': 'Facture déposée : achat ajouté', 'gestionLireFacture/rattacher': 'Facture déposée et rangée ici',
  'gestionDepense/attendreFacture': 'Facture attendue', 'gestionDepense/arreter': 'Dépense arrêtée', 'gestionDepense/supprimer': 'Achat supprimé',
  'admin/nom': 'Nom de la famille changé', 'admin/responsable': 'Responsable ajouté', 'admin/plusResponsable': 'Responsable retiré',
  'admin/proprietaire': 'Propriétaire changé', 'admin/accepte': 'Proche accepté', 'admin/retire': 'Proche retiré',
};

const deux = (n) => String(n).padStart(2, '0');
const quand = (ms) => { const d = new Date(ms); return `${deux(d.getDate())}/${deux(d.getMonth() + 1)} à ${d.getHours()} h ${deux(d.getMinutes())}`; };
const estDate = (v) => typeof v === 'number' && v > 1e12 && v < 4e12;

// Une valeur lisible : oui/non, dates, montants en centimes, états traduits ; rien de technique.
export function valeurLisible(champ, v, traduire = () => null) {
  if (v === null || v === undefined || v === '') return 'vide';
  const t = traduire(champ, v);
  if (t) return t;
  if (typeof v === 'boolean') return v ? 'oui' : 'non';
  if (estDate(v)) return quand(v);
  if (['prix', 'prixApres', 'montant', 'tva', 'prixAchat', 'simCout'].includes(champ) && typeof v === 'number') return `${(v / 100).toFixed(2).replace('.', ',')} €`;
  if (typeof v === 'string' && /^[[{]/.test(v)) return 'changé';
  // Identifiant interne (fiche liée) : on ne montre pas la suite de lettres.
  if (typeof v === 'string' && /^[A-Za-z0-9_-]{18,}$/.test(v) && !/^\d+$/.test(v)) return 'une autre fiche';
  return String(v);
}

function el(tag, classe, texte) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texte != null) e.textContent = texte;
  return e;
}

export function ligneHistorique(l, traduire) {
  const li = el('li', 'histo-ligne');
  const geste = GESTES[`${l.fonction}/${l.action}`] || GESTES[l.fonction] || 'Changement';
  const qui = typeof l.qui === 'string' && l.qui ? ` · par ${l.qui.split('@')[0]}` : '';
  const tete = el('div', 'histo-tete');
  tete.append(el('b', null, geste), el('span', 'muted', ` · ${quand(l.le)}${qui}`));
  li.append(tete);
  if (l.supprimee) li.append(el('div', 'histo-champ', 'La fiche a été supprimée.'));
  if (l.creee) return li;
  for (const c of (l.champs || []).slice(0, 12)) {
    const ligne = el('div', 'histo-champ');
    ligne.append(el('span', 'histo-nom', `${CHAMPS[c.champ] || 'Autre détail'} : `),
      el('span', 'histo-avant', valeurLisible(c.champ, c.avant, traduire)), document.createTextNode(' → '),
      el('span', 'histo-apres', valeurLisible(c.champ, c.apres, traduire)));
    li.append(ligne);
  }
  return li;
}

// Cartes ouvertes : une fiche redessinée après un changement rouvre et relit son historique (le changement y est).
const ouvertes = new Set();

// Carte repliée « Changements faits dans l'admin » ; traduire(champ, valeur) → texte ou null (états, statuts…).
export function carteHistorique(type, id, { traduire } = {}) {
  const d = el('details', 'card repli historique-fiche no-print');
  d.dataset.type = type;
  d.dataset.id = id;
  const s = el('summary');
  s.append(el('h2', null, 'Changements faits dans l\'admin'));
  const corps = el('div', 'histo-corps');
  d.append(s, corps);
  let lu = false;
  const lire = async () => {
    lu = true;
    corps.replaceChildren(el('p', 'muted small', 'Lecture de l\'historique…'));
    try {
      const { lignes = [] } = await appeler('gestionHistorique', { action: 'lire', type, id });
      if (!lignes.length) { corps.replaceChildren(el('p', 'muted small', 'Aucun changement noté depuis l\'admin pour l\'instant.')); return; }
      const liste = el('ul', 'histo-liste');
      const montrer = (n) => liste.replaceChildren(...lignes.slice(0, n).map((l) => ligneHistorique(l, traduire)));
      montrer(10);
      corps.replaceChildren(liste);
      if (lignes.length > 10) {
        const plus = el('button', 'secondary small-btn', 'Voir les plus anciens');
        plus.type = 'button';
        plus.addEventListener('click', () => { montrer(lignes.length); plus.remove(); });
        corps.append(plus);
      }
    } catch (e) {
      lu = false;
      const p = el('p', 'small', `${messageErreur(e)} `);
      const r = el('button', 'secondary small-btn', 'Réessayer');
      r.type = 'button';
      r.addEventListener('click', lire);
      corps.replaceChildren(p, r);
    }
  };
  const cle = `${type}_${id}`;
  d.addEventListener('toggle', () => {
    if (d.open) ouvertes.add(cle); else ouvertes.delete(cle);
    if (d.open && !lu) lire();
  });
  if (ouvertes.has(cle)) d.open = true;
  return d;
}
