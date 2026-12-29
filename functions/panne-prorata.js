// Panne de tablette : les jours sans tablette sont remboursés au prorata du mois payé (Tanguy, 29/12). Papote calcule et
// propose, dans « À faire » ; rien n'est remboursé sans l'accord de Tanguy.
//   Jours : du signalement de la panne (jour compris) au premier allumage de la tablette suivante, réparée ou remplaçante
//   (jour non compris, 1 au moins). Abonnement arrêté entre-temps et tablette rendue : jusqu'à l'arrêt.
//   Montant : chaque jour vaut sa part du mois où il tombe, au prix payé pour ce mois (code promo déduit). On attend donc
//   que ce mois soit prélevé. Mois jamais payé (offert, hospitalisation, annulé) ou déjà rendu : rien de plus.
// commandes/{id} :
//   panneSuivie     : true tant qu'une panne reste à calculer ou à décider (lue chaque matin, suivre)
//   pannesPassees   : [{ debut, fin }] pannes finies pas encore décidées quand la suivante a été déclarée
//   pannesProposees : [{ debut, fin, arret? (arrêtée par la fin de l'abonnement), jours, montant, lignes: [{ facture, jours, sur, paye, montant }] }]
//   pannesReglees   : [{ debut, statut: 'rembourse' | 'non' | 'rien', montant?, le, par? }]

const regles = require('./abonnement');

const JOUR = 24 * 3600e3;
const idDe = (x) => (typeof x === 'string' ? x : x && x.id) || null;
const ms = regles.enMillis;

const { numeroJour, joursEnPause } = require('./pause-impaye');

// La panne notée dans « remplacement ». → { debut, fin (ms, ou null : pas finie) }, ou null (pas une panne, ou annulée).
function panneEnCours(c, finLe = null) {
  const r = c.remplacement || {};
  if (r.raison !== 'panne') return null;
  const debut = ms(r.sansTabletteDepuis) || ms(r.demandeLe) || ms(r.le);
  if (!debut) return null;
  const rendue = c.restitution && ms(c.restitution.recueLe);
  const recue = ['fait', 'reparation'].includes(r.statut);
  if (!recue && !(r.statut === 'sans-suite' && rendue) && r.statut !== 'attente-retour') return null;
  let fin = recue ? ms(r.arriveeLe) : null;
  const arret = !!finLe && (fin ? fin > finLe : !!(recue || rendue));
  if (arret) fin = finLe;
  return { debut, fin: fin ? Math.max(fin, debut) : null, ...(arret ? { arret } : {}) };
}

// À écrire avec une nouvelle déclaration (ou un autre remplacement), qui efface « remplacement ».
//   → { champs, depuis } : champs de la commande ; depuis : début de la panne d'avant si aucune tablette n'est arrivée entre.
function avantDeRemplacer(c) {
  const p = panneEnCours(c);
  const r = c.remplacement || {};
  if (!p || r.statut === 'attente-retour' || (c.pannesReglees || []).some((x) => x.debut === p.debut)) return { champs: {}, depuis: null };
  if (p.fin == null) return { champs: {}, depuis: p.debut };
  const passees = (c.pannesPassees || []).filter((x) => x.debut !== p.debut);
  return { champs: { pannesPassees: [...passees, p] }, depuis: null };
}

// Pannes pas encore décidées. → [{ debut, fin | null }], la plus ancienne d'abord.
function aDecider(c, finLe = null) {
  const reglees = new Set((c.pannesReglees || []).map((x) => x.debut));
  const encours = panneEnCours(c, finLe);
  const passees = (c.pannesPassees || []).filter((x) => !encours || x.debut !== encours.debut);
  return [...passees, ...(encours ? [encours] : [])].filter((x) => !reglees.has(x.debut)).sort((x, y) => x.debut - y.debut);
}

const horsCompte = (c, id) => !id.startsWith('sub_') || regles.materielOffert(c) || !!c.retractation || c.expedition === 'annulee';

// Les mois prélevés de l'abonnement depuis « depuis ». → [{ debut, fin (ms), facture, statut, paye, paiement }].
async function moisPreleves({ stripe, id, c, depuis, finLe }) {
  const mois = [];
  for await (const f of pages(stripe, {
    ...(c.stripeCustomerId ? { customer: c.stripeCustomerId } : { subscription: id }), limit: 100,
    created: { gte: Math.floor((depuis - JOUR) / 1000) },
  })) {
    const dernier = (f.metadata || {}).dernierMois === '1' && f.metadata.commande === id;
    if (!dernier && !(idDe(f.subscription) === id && f.billing_reason === 'subscription_cycle')) continue;
    const fin = dernier && finLe ? finLe : f.created * 1000; // prélevé à la fin du mois
    mois.push({ debut: regles.debutDuMois(fin, dernier ? null : f.period_start), fin, facture: f.id, statut: f.status, paye: f.amount_paid || 0, paiement: idDe(f.payment_intent) });
  }
  return mois.sort((x, y) => x.fin - y.fin);
}
async function* pages(stripe, params) {
  let apres = null;
  for (;;) {
    const p = await stripe.invoices.list({ ...params, ...(apres ? { starting_after: apres } : {}) });
    yield* p.data;
    if (!p.has_more || !p.data.length) return;
    apres = p.data[p.data.length - 1].id;
  }
}

// Partage les jours de la panne entre les mois prélevés (pur). Un jour ne compte que dans un seul mois.
// pauses : jours en pause pour impayé, déjà retirés du mois payé (pause-impaye.js) : ni rendus, ni comptés dans le mois.
function partager(panne, mois, pauses = new Set()) {
  const a = numeroJour(panne.debut);
  const b = Math.max(numeroJour(panne.fin), a + 1);
  const pris = new Set();
  const lignes = [];
  for (const m of mois) {
    const [d, f] = [numeroJour(m.debut), numeroJour(m.fin)];
    let n = 0;
    for (let j = Math.max(a, d); j < Math.min(b, f); j++) if (!pris.has(j) && !pauses.has(j)) { pris.add(j); n++; }
    let sur = 0;
    for (let j = d; j < f; j++) if (!pauses.has(j)) sur++;
    if (n) lignes.push({ ...m, jours: n, sur });
  }
  return { jours: b - a, dernierJour: b - 1, lignes };
}

// Combien rendre pour cette panne ? → { attendre: raison } ou { jours, montant, lignes }. finie : l'abonnement est arrêté et
// plus aucun mois ne viendra.
async function calculer({ stripe, id, c, panne, finLe = null, finie = false }) {
  if (panne.fin == null) return { attendre: 'tablette' };
  const mois = await moisPreleves({ stripe, id, c, depuis: panne.debut, finLe });
  const p = partager(panne, mois, joursEnPause(c));
  if (!finie && !mois.some((m) => numeroJour(m.fin) > p.dernierJour)) return { attendre: 'prelevement' };
  if (p.lignes.some((l) => ['open', 'draft'].includes(l.statut))) return { attendre: 'paiement' };
  const lignes = [];
  for (const l of p.lignes) {
    if (l.statut !== 'paid' || !(l.paye > 0) || !l.paiement) continue;
    const pi = await stripe.paymentIntents.retrieve(l.paiement, { expand: ['latest_charge'] });
    const charge = pi.latest_charge && typeof pi.latest_charge === 'object' ? pi.latest_charge : null;
    const reste = (charge ? charge.amount : l.paye) - ((charge && charge.amount_refunded) || 0);
    const montant = Math.min(Math.round((l.paye * l.jours) / l.sur), reste);
    if (montant > 0) lignes.push({ facture: l.facture, paiement: l.paiement, jours: l.jours, sur: l.sur, paye: l.paye, montant });
  }
  return { jours: p.jours, montant: lignes.reduce((t, l) => t + l.montant, 0), lignes };
}

// Fin de l'abonnement chez Stripe. → { finLe, finie }.
async function finDe(stripe, id, c, maintenant) {
  const abo = await stripe.subscriptions.retrieve(id);
  const finLe = abo.ended_at ? abo.ended_at * 1000 : null;
  // Le dernier mois est noté juste après l'arrêt ; sans note au bout de 3 jours, il n'y en aura pas (arrêt pour impayé).
  return { finLe, finie: !!finLe && (!!c.dernierMois && c.dernierMois.statut !== 'en-cours' || maintenant - finLe > 3 * JOUR) };
}

// Recalcule les propositions d'une commande et les écrit. → les propositions.
async function proposer({ db, stripe, ref, maintenant = Date.now() }) {
  const { FieldValue } = require('firebase-admin/firestore');
  const c = (await ref.get()).data();
  if (!c) return [];
  const fermer = async () => { await ref.update({ panneSuivie: FieldValue.delete(), pannesProposees: FieldValue.delete() }); return []; };
  if (horsCompte(c, ref.id)) return fermer();
  const { finLe, finie } = await finDe(stripe, ref.id, c, maintenant);
  const pannes = aDecider(c, finLe);
  const proposees = [];
  const rien = [];
  for (const panne of pannes) {
    const r = await calculer({ stripe, id: ref.id, c, panne, finLe, finie });
    if (r.attendre) continue;
    if (r.montant > 0) proposees.push({ ...panne, jours: r.jours, montant: r.montant, lignes: r.lignes.map(({ paiement, ...l }) => l) });
    else rien.push({ debut: panne.debut, statut: 'rien', le: maintenant });
  }
  await db.runTransaction(async (tx) => {
    const x = (await tx.get(ref)).data() || {};
    const reglees = x.pannesReglees || [];
    const nouvelles = rien.filter((n) => !reglees.some((y) => y.debut === n.debut));
    const toutes = [...reglees, ...nouvelles];
    const reste = aDecider({ ...x, pannesReglees: toutes }, finLe);
    const gardees = proposees.filter((p) => reste.some((y) => y.debut === p.debut && y.fin === p.fin));
    tx.update(ref, {
      pannesProposees: gardees.length ? gardees : FieldValue.delete(),
      ...(nouvelles.length ? { pannesReglees: toutes } : {}),
      ...(reste.length ? {} : { panneSuivie: FieldValue.delete() }),
    });
  });
  return proposees;
}

// Chaque matin.
async function suivre({ db, stripe, logger, maintenant = Date.now() }) {
  const suivies = await db.collection('commandes').where('panneSuivie', '==', true).get();
  for (const d of suivies.docs) {
    await proposer({ db, stripe, ref: d.ref, maintenant })
      .catch((e) => logger.warn(`Commande ${d.id} : jours de panne non calculés (${e.message}), nouvel essai demain.`));
  }
}

// Note une panne réglée et retire sa proposition. → false : elle l'était déjà.
async function regler(db, ref, note, plus = () => ({})) {
  const { FieldValue } = require('firebase-admin/firestore');
  return db.runTransaction(async (tx) => {
    const c = (await tx.get(ref)).data() || {};
    if ((c.pannesReglees || []).some((x) => x.debut === note.debut)) return false;
    const restantes = (c.pannesProposees || []).filter((x) => x.debut !== note.debut);
    tx.update(ref, { pannesReglees: [...(c.pannesReglees || []), note], pannesProposees: restantes.length ? restantes : FieldValue.delete(), ...plus(c) });
    return true;
  });
}

// Tanguy a dit oui au montant affiché. Recalculé chez Stripe juste avant : s'il a changé, rien ne part.
// Rejouable : ce qui est déjà rendu pour cette panne (marque chez Stripe) n'est jamais rendu deux fois.
// → { ok, montant, jours, premier } ; { ok, deja } ; ou { ok: false, message }.
async function rembourser({ db, stripe, ref, debut, montant, qui, maintenant = Date.now() }) {
  const c = (await ref.get()).data() || {};
  const deja = (c.pannesReglees || []).find((x) => x.debut === debut);
  if (deja) return { ok: true, deja: true, montant: deja.montant || 0, statut: deja.statut };
  const { finLe, finie } = await finDe(stripe, ref.id, c, maintenant);
  const panne = aDecider(c, finLe).find((x) => x.debut === debut);
  const vue = (c.pannesProposees || []).find((x) => x.debut === debut);
  if (horsCompte(c, ref.id) || !panne || !vue) return { ok: false, message: 'Cette panne n\'est plus à rembourser : rechargez la page.' };
  // Un essai coupé au milieu : les mois déjà rendus gardent le montant de la proposition.
  const rendus = new Map();
  const r = await calculer({ stripe, id: ref.id, c, panne, finLe, finie });
  for (const l of vue.lignes) {
    const f = await stripe.invoices.retrieve(l.facture);
    const { data } = await stripe.refunds.list({ payment_intent: idDe(f.payment_intent), limit: 100 });
    const fait = data.find((x) => (x.metadata || {}).panne === String(debut) && !['failed', 'canceled'].includes(x.status));
    if (fait) rendus.set(l.facture, fait);
  }
  const lignes = r.attendre ? [] : r.lignes.filter((l) => !rendus.has(l.facture));
  const total = lignes.reduce((t, l) => t + l.montant, 0) + [...rendus.values()].reduce((t, x) => t + x.amount, 0);
  if (vue.montant !== montant || total !== montant) {
    await proposer({ db, stripe, ref, maintenant });
    return { ok: false, message: 'Le montant a changé depuis l\'affichage : rechargez la page. Rien n\'a été remboursé.' };
  }
  for (const l of lignes) {
    rendus.set(l.facture, await stripe.refunds.create({
      payment_intent: l.paiement, amount: l.montant, reason: 'requested_by_customer',
      metadata: { commande: ref.id, motif: 'panne', panne: String(debut) },
    }, { idempotencyKey: `panne-${l.facture}-${debut}-${l.montant}` }));
  }
  const notes = [...rendus].map(([facture, x]) => ({ facture, montant: x.amount, remboursement: x.id, le: maintenant, par: qui, motif: 'panne', jours: (vue.lignes.find((l) => l.facture === facture) || {}).jours || null }));
  const premier = await regler(db, ref, { debut, fin: panne.fin, jours: vue.jours, statut: 'rembourse', montant: total, le: maintenant, par: qui },
    (x) => ({ moisRembourses: [...(x.moisRembourses || []), ...notes.filter((n) => !(x.moisRembourses || []).some((y) => y.remboursement === n.remboursement))] }));
  return { ok: true, montant: total, jours: vue.jours, debut, fin: panne.fin, premier };
}

const refuser = ({ db, ref, debut, qui, maintenant = Date.now() }) => regler(db, ref, { debut, statut: 'non', le: maintenant, par: qui });

// Lignes « À faire ». euros : mail.euros.
const lignesAFaire = (c, euros) => (c.retractation || c.expedition === 'annulee' ? [] : (c.pannesProposees || []).map((p) => (
  `Panne de tablette chez ${c.nom || c.email || 'un client'} : rembourser ${euros(p.montant)} pour ${p.jours} jour${p.jours > 1 ? 's' : ''} sans tablette ?`)));

module.exports = { numeroJour, panneEnCours, avantDeRemplacer, aDecider, partager, calculer, proposer, suivre, rembourser, refuser, lignesAFaire };
