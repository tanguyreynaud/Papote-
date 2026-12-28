// Notification sur le téléphone de Tanguy (et des personnes de l'admin qui l'ont demandée) quand quelque chose demande
// un geste (Tanguy, 25/12). Pas de nouvelle liste d'événements à tenir : chaque e-mail qui part vers contact@ pour
// prévenir Papote (nouvelle commande, alerte, remarque, demande de rappel, SEPA refusé…) part aussi en notification,
// avec son titre ; les récapitulatifs (semaine, livres, budget, bilan du support) restent seulement des e-mails.
//
// Jetons : adminPush/{uid} = { tokens: [...], email, majLe } (écrits par gestionNotifAdmin, admin web/admin-sw.js).
// Le message ouvre l'admin sur la commande quand l'e-mail a un bouton « Ouvrir la commande ».
// Garde-fous : le même titre dans les 10 minutes ne renotifie pas, 40 notifications par jour au plus.

'use strict';

const JETON_MAX = 4096;
const PAR_JOUR = 40;
const MEME_TITRE_MS = 10 * 60e3;

// Lien de l'admin porté par l'e-mail (bouton « Ouvrir la commande ») : seulement le morceau après #, vérifié.
function lienDuMail(contenu) {
  const m = /admin\.html(#[A-Za-z0-9/_%.-]{1,200})/.exec(String((contenu && contenu.html) || ''));
  return m ? m[1] : '#accueil';
}

// Visible téléphone verrouillé : ni adresse e-mail ni numéro de téléphone (relecture admin-8, point 5).
const texteCourt = (contenu) => String((contenu && contenu.text) || '')
  .split(/\n+/).map((l) => l.trim()).filter((l) => l && !/^https?:\/\//.test(l)).slice(1, 3).join(' ')
  .replace(/[^\s<>()]+@[^\s<>()]+\.[a-z]{2,}/gi, '…').replace(/(\+33|0)[\s.]?[1-9]([\s.]?\d{2}){4}/g, '…').slice(0, 180);

// Faut-il notifier cet envoi ? options : celles de mail.envoyer ({ a, contenu }).
function aNotifier(options, emailPapote) {
  const c = options && options.contenu;
  if (!c || String(options.a || '').toLowerCase() !== emailPapote) return false;
  return !(c.sansNotification === true || c.marketing === true || c.confort === true);
}

async function envoyer(db, { titre, texte = '', lien = '#accueil' }, { messagerie, pour = null, maintenant = Date.now(), logger = console } = {}) {
  const jour = new Date(maintenant).toISOString().slice(0, 10);
  const compteur = db.doc('gestion/notifAdmin');
  // Même alerte (titre ET texte) dans les 10 minutes : une seule notification. Le titre seul ne suffit pas (« Prélèvement
  // SEPA refusé » pour deux familles différentes, relecture admin-8, point 8).
  const empreinte = `${titre}|${texte}`.slice(0, 400);
  const permis = await db.runTransaction(async (tx) => {
    const d = (await tx.get(compteur)).data() || {};
    const n = d.jour === jour ? Number(d.n) || 0 : 0;
    const recents = (d.jour === jour && Array.isArray(d.recents) ? d.recents : []).filter((r) => maintenant - r.le < MEME_TITRE_MS);
    if (recents.some((r) => r.cle === empreinte)) return false;
    // Au plafond : une dernière notification le dit, puis plus rien jusqu'au lendemain (les e-mails, eux, partent).
    if (n > PAR_JOUR) return false;
    tx.set(compteur, { jour, n: n + 1, recents: [...recents, { cle: empreinte, le: maintenant }].slice(-20) });
    return n === PAR_JOUR ? 'plafond' : true;
  });
  if (!permis) return 0;
  if (permis === 'plafond') {
    titre = 'Beaucoup d\'alertes aujourd\'hui';
    texte = `Plus de ${PAR_JOUR} alertes : les suivantes arrivent seulement par e-mail jusqu'à demain.`;
    lien = '#accueil';
  }
  // pour(uid) : seulement les téléphones de certaines personnes (les responsables, pour un PC à autoriser).
  const tous = (await db.collection('adminPush').get()).docs;
  const choisis = pour ? await Promise.all(tous.map((d) => pour(d.id))) : null;
  const docs = choisis ? tous.filter((d, i) => choisis[i]) : tous;
  const jetons = [...new Set(docs.flatMap((d) => d.get('tokens') || []).filter((t) => typeof t === 'string' && t && t.length <= JETON_MAX))];
  if (!jetons.length) return 0;
  const data = { type: 'admin', titre: String(titre).slice(0, 120), texte: String(texte).slice(0, 180), lien };
  const r = await messagerie().sendEachForMulticast({ tokens: jetons, data, android: { priority: 'high', ttl: 6 * 3600e3 }, webpush: { headers: { Urgency: 'high', TTL: String(6 * 3600) } } });
  // Jetons qui n'existent plus (téléphone changé, notifications retirées) : rangés hors de la liste.
  const perimes = new Set(r.responses.map((x, i) => (!x.success && /registration-token-not-registered|invalid-registration-token/.test(String(x.error && x.error.code)) ? jetons[i] : null)).filter(Boolean));
  if (perimes.size) {
    await Promise.all(docs.map((d) => {
      const garde = (d.get('tokens') || []).filter((t) => !perimes.has(t));
      return garde.length === (d.get('tokens') || []).length ? null : d.ref.update({ tokens: garde });
    })).catch((e) => logger.warn('Jetons admin périmés', e.message));
  }
  return r.successCount;
}

// Branché sur mail.surReussite (index.js).
async function apresMail(db, options, { emailPapote, messagerie, logger = console }) {
  if (!aNotifier(options, emailPapote)) return 0;
  const c = options.contenu;
  return envoyer(db, { titre: c.subject || 'Papote', texte: texteCourt(c), lien: lienDuMail(c) }, { messagerie, logger });
}

// Jeton d'un téléphone : { action: 'ajouter' | 'retirer', jeton }.
async function ranger(db, uid, email, { action, jeton }, maintenant = Date.now()) {
  if (typeof jeton !== 'string' || !jeton || jeton.length > JETON_MAX) throw new Error('Jeton illisible.');
  const ref = db.doc(`adminPush/${uid}`);
  return db.runTransaction(async (tx) => {
    const avant = ((await tx.get(ref)).data() || {}).tokens || [];
    const tokens = action === 'retirer' ? avant.filter((t) => t !== jeton) : [...avant.filter((t) => t !== jeton), jeton].slice(-5);
    tx.set(ref, { tokens, email: email || null, majLe: maintenant });
    return tokens.length;
  });
}

module.exports = { aNotifier, lienDuMail, texteCourt, envoyer, apresMail, ranger, PAR_JOUR };
