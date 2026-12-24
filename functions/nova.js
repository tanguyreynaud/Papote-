// NOVA : Papote déclarée « services à la personne » (téléassistance, D.7231-1), crédit d'impôt de 50 % pour ses
// clients (Tanguy 21/12). Tout est prêt et éteint tant qu'il n'y a pas de numéro.
//
// Deux interrupteurs, à basculer le même jour :
//   - le site : var NOVA = 'SAP…' dans vitrine/accueil.html, vitrine/commande.html et vitrine/decouvrir.html. Le chat le lit dans la page
//     (numeroDuSite) : il parle du crédit d'impôt exactement quand le site en parle, jamais avant ;
//   - le serveur : NUMERO ci-dessous, pour les attestations fiscales annuelles (attestations.js).
//
// Règles fiscales (recherche du 21/12, BOFiP BOI-IR-RICI-150-20) : la base est tout ce qui est facturé au titre du
// service (abonnement et mise en service), sans la fourniture de matériel. Le crédit revient à la personne chez qui le
// service est rendu ; à un enfant qui paie pour son parent seulement si le parent touche l'APA.

const NUMERO = '';

// Numéro NOVA écrit dans la page du site ('' : éteint). Seulement un numéro plausible (SAP + 9 chiffres).
function numeroDuSite(html) {
  const m = /var\s+NOVA\s*=\s*'([^']*)'/.exec(String(html || ''));
  const n = m ? m[1].trim() : '';
  return /^SAP\d{9}$/.test(n) ? n : '';
}

// Retire de la page chaque élément qui porte la classe `classe` (avec son contenu, balises imbriquées comprises).
function sansClasse(html, classe) {
  let s = String(html || '');
  const ouverture = new RegExp(`<([a-z][a-z0-9]*)\\b[^>]*\\bclass="[^"]*\\b${classe}\\b[^"]*"[^>]*>`, 'i');
  for (let garde = 0; garde < 200; garde++) {
    const m = ouverture.exec(s);
    if (!m) break;
    const tag = m[1].toLowerCase();
    const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi');
    re.lastIndex = m.index + m[0].length;
    let profondeur = 1;
    let fin = s.length;
    for (let t = re.exec(s); t; t = re.exec(s)) {
      profondeur += t[1] ? -1 : 1;
      if (!profondeur) { fin = t.index + t[0].length; break; }
    }
    s = s.slice(0, m.index) + s.slice(fin);
  }
  return s;
}

// Ce que voit le visiteur : sans numéro, rien de ce qui est caché derrière NOVA ; avec, plus l'ancien affichage.
const pageVisible = (html, numero) => (numero ? sansClasse(html, 'sans-nova') : sansClasse(html, 'avec-nova'));

// Lignes du guide du chat qui disent « pas d'avantage fiscal » : remplacées le jour NOVA.
const LIGNES_SANS_NOVA = [/^- Aide fiscale, crédit d'impôt, agrément .*$/m, /^- Attestation pour l'APA, la mutuelle ou une aide : .*$/m];

const guideNova = (numero) => `# Crédit d'impôt (services à la personne)

- Deux offres, même tablette prêtée, même mise en service de 60 € : 29,90 € par mois avec la carte SIM (aucune box nécessaire), ou 19,90 € par mois quand la tablette passe par la box internet du proche (sans carte SIM ; il faut le code Wi-Fi de la box au premier allumage). Le site le demande dans « Voir mon prix ».
- Offre sur la box, ce qui change : pas de carte SIM, donc pas de ligne téléphonique. « Appeler » et le bouton SOS passent par l'appli Papote de la famille, SANS SMS ni appel téléphonique : chaque proche garde l'appli avec les notifications autorisées. Box en panne ou débranchée : ni appel ni SOS. Pas de limite de 1 Go. Au premier allumage, la tablette demande le Wi-Fi : choisir la box, taper son code. Tout ce que ce guide dit de la carte SIM, du 1 Go, du SMS du SOS et de « rien à toucher à l'allumage » ne vaut que pour l'offre avec carte SIM : si on ne sait pas laquelle, demander si la tablette passe par la box.
- Papote est déclarée « services à la personne » (n° ${numero}). L'abonnement et la mise en service ouvrent droit à un crédit d'impôt de 50 %. Toujours annoncer d'abord le prix payé chaque mois (29,90 € ou 19,90 €), puis, à part, ce qu'il en reste après crédit d'impôt : 14,95 € par mois ou 9,95 € par mois, et 30 € qui reviennent sur les 60 € de mise en service. Ne jamais donner 14,95 € ou 9,95 € comme « le prix ». C'est un crédit, pas une réduction : la moitié est versée même à une personne qui ne paie pas d'impôts. Toujours dire « selon votre situation » ; ne jamais promettre un montant exact pour une personne.
- Qui en profite : la personne chez qui la tablette est installée, quand l'abonnement est payé depuis SON compte (sa carte ou son compte bancaire, à son nom). Un enfant qui paie pour son parent n'y a droit que si le parent touche l'APA (allocation personnalisée d'autonomie). Sinon, le plus simple : payer avec la carte ou le compte du parent, à son nom, sur la page de paiement ; l'enfant garde l'appli et gère tout. Déjà commandé au nom de l'enfant : demande de contact pour passer l'abonnement au nom du parent.
- Pas d'âge minimum, pas de condition de ressources. Le site a un bouton « Suis-je éligible ? » qui répond en deux questions.
- L'attestation fiscale : chaque année en janvier, Papote envoie par e-mail l'attestation de l'année passée, à celui qui paie ; elle est aussi dans l'appli (Réglages, « Mon profil », « Factures et résiliation »). Elle donne le montant à déclarer. Première attestation : début 2028, pour 2027.
- Déclarer : au printemps, dans la déclaration de revenus (en ligne : rubrique « Charges », « Emploi d'un salarié à domicile / services à la personne »), recopier le montant de l'attestation dans la case qu'elle indique (en général 7DB ; pour un parent qui touche l'APA, l'enfant suit ce que dit l'attestation). Les impôts versent la moitié l'été suivant (une avance peut arriver dès janvier). Pour un cas particulier, renvoyer vers impots.gouv.fr ou le centre des impôts : ne pas inventer.
- Attestation perdue, montant qui paraît faux, besoin d'une attestation pour une autre personne : demande de contact.
- APA, mutuelle, aide du département : la facture mensuelle et l'attestation annuelle sont dans l'appli ; une aide du département se demande au département.`;

// Guide du chat selon l'état du site : inchangé sans numéro.
function connaissances(guide, numero) {
  if (!numero) return guide;
  let g = String(guide);
  for (const re of LIGNES_SANS_NOVA) g = g.replace(re, '');
  return `${g.replace(/\n{3,}/g, '\n\n')}\n\n${guideNova(numero)}\n`;
}

module.exports = { NUMERO, numeroDuSite, sansClasse, pageVisible, connaissances, guideNova, LIGNES_SANS_NOVA };
