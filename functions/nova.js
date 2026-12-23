// NOVA : Papote déclarée « services à la personne » (téléassistance, D.7231-1), crédit d'impôt de 50 % pour ses
// clients (Tanguy 21/12). Tout est prêt et éteint tant qu'il n'y a pas de numéro.
//
// Deux interrupteurs, à basculer le même jour :
//   - le site : var NOVA = 'SAP…' dans vitrine/accueil.html et vitrine/commande.html. Le chat le lit dans la page
//     (numeroDuSite) : il parle du crédit d'impôt exactement quand le site en parle, jamais avant ;
//   - le serveur : NUMERO ci-dessous, pour les attestations fiscales annuelles (attestations.js).
//
// Règles fiscales (recherche du 21/12, complétée le 23/12, BOFiP BOI-IR-RICI-150-10 et 150-20) : la base est tout ce qui est facturé au titre du
// service (abonnement et mise en service), sans la fourniture de matériel. Le crédit revient à la personne chez qui le
// service est rendu ; à un enfant qui paie pour son parent seulement si le parent touche l'APA. En EHPAD : aucun texte ne l'interdit ni ne le permet clairement,
// donc « à confirmer avec vos impôts », jamais promis (Tanguy 23/12) tant que l'administration n'a pas répondu oui par écrit (voir eligible.js, EHPAD_OK).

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

- Papote est déclarée « services à la personne » (n° ${numero}). L'abonnement et la mise en service ouvrent droit à un crédit d'impôt de 50 % : 14,95 € par mois au lieu de 29,90 €, et 30 € remboursés sur les 60 € de mise en service. C'est un crédit, pas une réduction : la moitié est versée même à une personne qui ne paie pas d'impôts. Toujours dire « selon votre situation » ; ne jamais promettre un montant exact pour une personne.
- Qui en profite : la personne chez qui la tablette est installée, quand l'abonnement est payé depuis SON compte (sa carte ou son compte bancaire, à son nom). Elle vit chez elle (logement à elle, loué, ou chez un proche qui l'héberge) ou en résidence seniors, résidence-services ou résidence autonomie.
- En EHPAD (maison de retraite médicalisée) ou en long séjour à l'hôpital : crédit d'impôt possible mais pas assuré, à confirmer avec le centre des impôts avant de compter dessus. Papote y marche au tarif de 29,90 € par mois et 60 € de mise en service. Le dire clairement dès que la personne parle d'EHPAD ou de maison de retraite ; dans ce cas, ne jamais annoncer 14,95 €, ne jamais dire que c'est accordé, ni que c'est interdit. Si le mot « maison de retraite » laisse un doute, demander si c'est un EHPAD. Entrée en EHPAD en cours d'année : les mois payés quand elle vivait chez elle comptent ; pour les suivants, à confirmer avec les impôts. Si un couple est séparé, c'est l'endroit où est la tablette qui compte.
- Un enfant ou un petit-enfant qui paie pour son parent ou grand-parent n'y a droit que si le parent touche l'APA (allocation personnalisée d'autonomie). Sinon, le plus simple : payer avec la carte ou le compte du parent, à son nom, sur la page de paiement ; l'enfant garde l'appli et gère tout. Il ne peut pas aussi déduire une pension alimentaire versée à ce même parent. Un neveu, un ami, un voisin ou une association qui paie n'y a pas droit. Déjà commandé au nom de l'enfant : demande de contact pour passer l'abonnement au nom du parent.
- Pas d'âge minimum, pas de condition de ressources. Le site a un bouton « Suis-je éligible ? » qui répond en deux ou trois questions.
- L'attestation fiscale : chaque année en janvier, Papote envoie par e-mail l'attestation de l'année passée, à celui qui paie ; elle est aussi dans l'appli (Réglages, « Mon profil », « Factures et résiliation »). Elle donne le montant à déclarer. Première attestation : début 2028, pour 2027.
- Déclarer : au printemps, dans la déclaration de revenus (en ligne : rubrique « Charges », « Emploi d'un salarié à domicile / services à la personne »), recopier le montant de l'attestation dans la case qu'elle indique (en général 7DB ; pour un parent qui touche l'APA, l'enfant suit ce que dit l'attestation). Les impôts versent la moitié l'été suivant (une avance peut arriver dès janvier). Les aides reçues pour payer Papote (APA, caisse de retraite, employeur) sont à retirer du montant. Le plafond de dépenses est commun à tous les services à domicile de la personne (ménage, aide à domicile). Pour un cas particulier, renvoyer vers impots.gouv.fr ou le centre des impôts : ne pas inventer.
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
