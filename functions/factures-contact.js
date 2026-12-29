// Factures arrivées à contact@ au lieu de factures@ (Tanguy, 28/12 : « j'ai mis contact et pas facture ») : lues quand
// même si elles viennent d'un vendeur de Papote et portent un PDF. contact@ reçoit aussi les messages des familles :
// la boîte n'est cherchée que par adresse de vendeur, un autre e-mail n'est ni ouvert, ni lu, ni marqué « lu ».
const { createHash } = require('node:crypto');

// Vendeurs qui ont déjà écrit à contact@ au 28/12. Les suivants s'ajoutent seuls : une facture transférée une fois à
// factures@ puis validée suffit (vendeursConnus, gestion.js).
const VENDEURS_DE_DEPART = ['@keyyo.com', '@postmarkapp.com', '@sendcloud.com'];
const PAR_RECHERCHE = 20;

const estVendeur = (adresse, vendeurs) => !!adresse && (vendeurs.has(adresse)
  || VENDEURS_DE_DEPART.some((d) => adresse.endsWith(d)));

// E-mails de ces vendeurs, d'après le serveur : les autres messages de la boîte ne sont même pas regardés.
async function chercher(client, depuis, vendeurs) {
  const cherches = [...new Set([...VENDEURS_DE_DEPART, ...vendeurs])];
  const uids = new Set();
  for (let i = 0; i < cherches.length; i += PAR_RECHERCHE) {
    const lot = cherches.slice(i, i + PAR_RECHERCHE).map((from) => ({ from }));
    for (const uid of await client.search({ since: depuis, or: lot }, { uid: true }) || []) uids.add(uid);
  }
  return [...uids];
}

// Structure d'un e-mail (imapflow, bodyStructure) : un PDF joint ? Sans télécharger l'e-mail.
function aUnPdf(partie) {
  if (!partie) return false;
  const nom = (partie.dispositionParameters && partie.dispositionParameters.filename) || (partie.parameters && partie.parameters.name) || '';
  return /^(application\/(x-)?)?pdf$/i.test(partie.type || '') || /\.pdf$/i.test(nom) || (partie.childNodes || []).some(aUnPdf);
}

// Vendeur d'un e-mail transféré : la première ligne « De : Vendeur <adresse> » du message cité.
function expediteurTransfere(texte) {
  for (const ligne of String(texte || '').split(/\r?\n/)) {
    const m = /^\s*[>*\s]*(?:De|From|Expéditeur)\s*\*?\s*:\s*(.*)$/i.exec(ligne);
    if (!m) continue;
    const a = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.exec(m[1]);
    return a ? a[0].toLowerCase() : null;
  }
  return null;
}

// Le même fichier transféré à factures@ et reçu à contact@ n'est lu qu'une fois.
const cleFichier = (piece) => `pj-${createHash('sha256').update(piece.content).digest('hex').slice(0, 24)}`;

module.exports = { estVendeur, chercher, aUnPdf, expediteurTransfere, cleFichier };
