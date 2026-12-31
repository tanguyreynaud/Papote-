// L'adresse e-mail d'une commande peut-elle recevoir des e-mails (Tanguy, 31/12) ? On demande à l'annuaire d'internet (DNS)
// si le domaine après le « @ » a une boîte aux lettres (MX, ou à défaut une adresse de serveur, comme le veut la norme).
// « marie@monentreprsie.fr » est refusée avant le paiement. Ce que ça ne voit pas : une faute AVANT le « @ », et un
// domaine mal tapé qui appartient à quelqu'un (« gmial.com ») : c'est le travail de vitrine/email-correcteur.js.
//
// Jamais bloquant à tort : réponse trop lente, annuaire en panne ou doute = l'adresse passe.
const dns = require('node:dns').promises;

const DELAI_MS = 1500;
const ABSENT = ['ENOTFOUND', 'ENODATA'];
// Déjà vus par cette instance : les grandes boîtes ne sont demandées qu'une fois.
const vus = new Map();

// Vrai : introuvable. Faux : quelque chose répond. Toute autre erreur remonte (doute).
async function introuvable(promesse) {
  try { await promesse; return false; } catch (e) {
    if (ABSENT.includes(e.code)) return true;
    throw e;
  }
}

async function chercher(domaine, r) {
  try {
    const mx = await r.resolveMx(domaine);
    // « MX nul » (RFC 7505) : le domaine dit lui-même qu'il ne reçoit rien.
    return mx.some((m) => m.exchange && m.exchange !== '.');
  } catch (e) {
    if (!ABSENT.includes(e.code)) throw e;
  }
  const [a, aaaa] = await Promise.all([introuvable(r.resolve4(domaine)), introuvable(r.resolve6(domaine))]);
  if (!a || !aaaa) return true;
  // Rien trouvé : l'annuaire marche-t-il ? S'il ne connaît plus Gmail non plus, c'est lui qui est en panne.
  await r.resolveMx('gmail.com');
  return false;
}

// false seulement si c'est certain ; true sinon.
async function recoitDesEmails(email, { resolveur = dns, delai = DELAI_MS, logger = console } = {}) {
  const domaine = String(email || '').split('@').pop().toLowerCase();
  if (vus.has(domaine)) return vus.get(domaine);
  let minuterie;
  try {
    const trop = new Promise((_, non) => { minuterie = setTimeout(() => non(new Error('trop long')), delai); });
    const oui = await Promise.race([chercher(domaine, resolveur), trop]);
    // Un refus n'est pas gardé : un domaine tout neuf peut arriver d'une minute à l'autre.
    if (oui && vus.size < 500) vus.set(domaine, true);
    return oui;
  } catch (e) {
    logger.warn(`Domaine ${domaine} pas vérifié, adresse acceptée`, e.code || e.message);
    return true;
  } finally {
    clearTimeout(minuterie);
  }
}

module.exports = { recoitDesEmails, _vus: vus };
