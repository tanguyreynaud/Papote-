// Paiements contestés à la banque (Tanguy, 30/12 : « il faut bien faire gaffe au moins impayé »). La banque reprend l'argent
// alors que Stripe garde la facture « payée » : ni les relances ni le contrôle de nuit des factures ne la voient. Chaque
// contestation reste donc montrée tant qu'elle n'est pas finie : gagnée (l'argent est revenu) ou notée réglée par Papote.
//
// commandes/{id}.contestations = [{ id, montant, motif, le (ms), rendu?, issue?: 'gagnee' | 'perdue', closLe?, regleeLe?, regleePar? }]
const ISSUES = { won: 'gagnee', warning_closed: 'gagnee', lost: 'perdue' };

// Encore à suivre ? Commande annulée et litige perdu : il n'y a rien à récupérer (la somme aurait été rendue), sauf si
// Papote l'avait déjà rendue (rendu, centimes).
const ouvertes = (c) => ((c && c.contestations) || [])
  .filter((x) => x.issue !== 'gagnee' && !x.regleeLe && !(x.issue === 'perdue' && c.expedition === 'annulee' && !x.rendu));

const somme = (liste) => liste.reduce((t, x) => t + (x.montant || 0), 0);

// La ligne « À faire » d'une commande, ou null.
function ligne(c, euros) {
  const o = ouvertes(c);
  if (!o.length) return null;
  const qui = c.nom || c.email || 'client';
  const perdues = o.filter((x) => x.issue === 'perdue');
  return perdues.length === o.length
    ? `Paiement repris par la banque : ${qui} doit encore ${euros(somme(o))}, l'appeler`
    : `Prélèvement contesté à la banque : ${qui} (${euros(somme(o))}), voir le litige dans Stripe`;
}

// Litige ouvert ou fermé chez Stripe : noté une seule fois par litige, même message rejoué ou reçu dans le désordre.
// → { snap, issue, change } ; change : false si on le savait déjà.
async function noter(db, ref, litige, { rendu = 0, maintenant = Date.now() } = {}) {
  const issue = ISSUES[litige.status] || null;
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return { snap: null, issue, change: true };
    const liste = snap.get('contestations') || [];
    const avant = liste.find((x) => x.id === litige.id);
    if (avant && (!issue || avant.issue === issue)) return { snap, issue: avant.issue || null, change: false };
    const neuve = { ...(avant || { id: litige.id, montant: litige.amount, motif: litige.reason || null, le: maintenant }), ...(rendu ? { rendu } : {}), ...(issue ? { issue, closLe: maintenant } : {}) };
    tx.update(ref, { contestations: avant ? liste.map((x) => (x.id === litige.id ? neuve : x)) : [...liste, neuve] });
    return { snap, issue, change: true };
  });
}

// « C'est réglé » dans l'admin : payé autrement, ou abandonné. → nombre de contestations rangées.
async function regler(db, ref, qui, maintenant = Date.now()) {
  return db.runTransaction(async (tx) => {
    const c = (await tx.get(ref)).data() || {};
    const o = ouvertes(c);
    if (o.length) tx.update(ref, { contestations: c.contestations.map((x) => (o.includes(x) ? { ...x, regleeLe: maintenant, regleePar: qui } : x)) });
    return o.length;
  });
}

module.exports = { ouvertes, somme, ligne, noter, regler };
