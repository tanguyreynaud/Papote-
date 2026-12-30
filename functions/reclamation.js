// Réclamer l'argent à un client qui ne paie plus et ne répond plus (Tanguy, 29 et 30/12 : « avec toi je le fais en 2 clics »).
// Tout ce qui est automatique est déjà passé (nouveaux essais, e-mails, mise en demeure par e-mail). L'écran de la fiche du
// client propose alors, dans l'ordre : appeler, la lettre recommandée, la plainte (seulement si la tablette est gardée) et la
// demande au tribunal (injonction de payer). Rien ne part d'ici : Papote prépare les papiers, Tanguy les envoie et le note.
//
// Montants : jamais écrits en dur. Mois dus = factures Stripe encore ouvertes ; matériel = prix acceptés à la commande
// (abonnement.js, BAREME). Jamais de « frais de dossier » ni de « recouvrement » : interdits envers un particulier.
// À qui : celui qui a souscrit (commandes/{id}.nom), pas le proche qui a seulement prêté sa carte (Code civil, 1342-1).
// Les autres responsables de la famille : pour joindre le client seulement, sans jamais parler de la dette.
//
// État : commandes/{id}.reclamation = { appels: [{ le, qui, nom, resultat, par }], adresse: { prenom, nom, ligne1, ligne2, cp,
// ville }, villeTribunal, lettre: { le, montant, numero, resultat, resultatLe, par }, anciennesLettres, plainte: { le, par },
// tribunal: { le, montant, par }, ferme: { le, motif, par } }.
const regles = require('./abonnement');
const JOUR = 86400e3;
const DELAI_JOURS = 15; // laissés au client par la lettre, à partir de sa réception
const POSTE_JOURS = 3; // réception supposée tant que le résultat du recommandé n'est pas noté
const FRAIS_TRIBUNAL = 4500; // commissaire de justice, à avancer (tarif 2026 : 42,23 € et les timbres)
const RESULTATS = { signee: 'signée', 'non-reclamee': 'pas retirée à la poste', inconnu: 'inconnu à cette adresse' };

const ms = (v) => regles.enMillis(v) ?? null;

// La commande est-elle à réclamer à la main ? Pure, testée.
function concernee(c) {
  if (!c || c.offerte || c.motif === 'deces') return false;
  return (!!c.restitution && c.restitution.statut === 'echec') || (!!c.dette && c.dette.statut === 'a-voir');
}
// La tablette est-elle gardée par le client (ni reçue, ni volée) ? Sinon, pas de plainte.
const tabletteGardee = (c) => !!(c.restitution && c.restitution.statut === 'echec' && !ms(c.restitution.recueLe) && c.restitution.vol !== true);

const NOMS = { tablette: 'tablette', chargeur: 'chargeur', cable: 'câble', sim: 'carte SIM' };
// Matériel dû : { montant, detail } ou null.
function materiel(c) {
  const r = c.restitution;
  if (!r || r.statut !== 'echec') return null;
  if (ms(r.recueLe)) {
    const montant = Math.max(0, (r.montant || 0) - (r.retenue || 0));
    return montant ? { montant, detail: (r.manquants || []).map((m) => NOMS[m] || m).join(', '), rendable: false } : null;
  }
  // Une part gardée sur un remboursement (changement d'avis) : seul le reste est dû.
  const entier = r.vol === true ? regles.montantManquants(c, regles.materielPrete(c), { vol: true }) : regles.penaliteRestitution(c);
  const montant = Math.max(0, entier - (r.retenue || 0));
  return montant ? { montant, detail: r.vol === true ? 'matériel volé' : regles.detailNonRendu(c), rendable: r.vol !== true } : null;
}

// Quand les suites (plainte, tribunal) s'ouvrent : 15 jours après la réception de la lettre. null : pas encore envoyée.
function suitesLe(rec) {
  const l = rec && rec.lettre;
  if (!l || !l.le) return null;
  const recue = l.resultat === 'signee' && l.resultatLe ? l.resultatLe : l.le + POSTE_JOURS * JOUR;
  return recue + DELAI_JOURS * JOUR;
}

// Y a-t-il quelque chose à faire maintenant pour cette réclamation ? (ligne « À faire »). Pure, testée.
// 'appeler' | 'lettre' | 'suites' | null (on attend, tout est fait, ou c'est fermé).
function prochaine(c, maintenant = Date.now()) {
  if (!concernee(c)) return null;
  const rec = c.reclamation || {};
  if (rec.ferme) return null;
  if (!rec.lettre) return (rec.appels || []).length ? 'lettre' : 'appeler';
  if (rec.lettre.resultat === 'inconnu' && !rec.tribunal && !rec.plainte) return 'lettre';
  if (rec.tribunal || rec.plainte) return null;
  return maintenant >= suitesLe(rec) ? 'suites' : null;
}

// « Le tribunal vaut le coup ? » : indicatif, ne bloque rien. signe : 'bon' | 'moyen' | 'mauvais'.
const REFUS = {
  expired_card: ['bon', 'Carte expirée'], insufficient_funds: ['mauvais', 'Pas assez d\'argent'],
  account_closed: ['mauvais', 'Compte fermé'], bank_account_closed: ['mauvais', 'Compte fermé'],
  lost_card: ['moyen', 'Carte perdue'], stolen_card: ['moyen', 'Carte volée'],
};
function avis({ rec = {}, refus = null, moisPayes = 0, total = 0 }) {
  const lignes = [];
  const r = rec.lettre && rec.lettre.resultat;
  lignes.push({ quoi: 'Adresse', signe: r === 'signee' ? 'bon' : r === 'inconnu' ? 'mauvais' : 'moyen',
    texte: r === 'signee' ? 'Bonne, lettre signée' : r === 'inconnu' ? 'Fausse' : r === 'non-reclamee' ? 'Lettre pas retirée' : 'Pas encore sûre' });
  const [signe, texte] = REFUS[refus] || ['moyen', refus ? 'Refusé par la banque' : 'Raison inconnue'];
  lignes.push({ quoi: 'Paiement', signe, texte });
  lignes.push({ quoi: 'Avant ça', signe: moisPayes >= 2 ? 'bon' : moisPayes ? 'moyen' : 'mauvais', texte: moisPayes ? `${moisPayes} mois payé${moisPayes > 1 ? 's' : ''}` : 'Aucun mois payé' });
  if (total < 2 * FRAIS_TRIBUNAL) lignes.push({ quoi: 'Somme', signe: 'mauvais', texte: 'Petite, pour 45 € à avancer' });
  const oui = r !== 'inconnu' && total >= FRAIS_TRIBUNAL && lignes.filter((l) => l.signe === 'mauvais').length < 2;
  return { oui, lignes };
}

const texte = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const couper = (nom) => { const m = String(nom || '').trim().split(/\s+/); return m.length > 1 ? { prenom: m[0], nom: m.slice(1).join(' ') } : { prenom: '', nom: m[0] || '' }; };

// Où écrire : l'adresse corrigée ici, sinon celle de la commande (si celui qui paie n'a pas changé), sinon celle du client Stripe.
function destinataire(c, client) {
  const a = c.reclamation && c.reclamation.adresse;
  if (a) return { ...a, corrigee: true };
  const change = (c.payeurs || []).length > 0;
  const brute = (!change && c.facturation && c.facturation.adresse) || (client && client.address) || null;
  const x = brute || {};
  return { ...couper(c.nom), ligne1: x.line1 || '', ligne2: x.line2 || '', cp: x.postal_code || '', ville: x.city || '', corrigee: false };
}
const adresseComplete = (a) => !!(a && a.nom && a.ligne1 && /^\d{5}$/.test(a.cp) && a.ville);

// dep : { db, stripe, logger, HttpsError }
function brancher(dep) {
  const erreur = (code, message) => new dep.HttpsError(code, message);
  const ref = (id) => dep.db().doc(`commandes/${id}`);

  // Tout ce qu'il faut pour l'écran et les papiers. Stripe illisible : refus net, jamais une somme fausse.
  async function dossier(id) {
    const snap = await ref(id).get();
    if (!snap.exists) throw erreur('not-found', 'Commande introuvable.');
    const c = snap.data();
    const rec = c.reclamation || {};
    if (!concernee(c)) return { id, c, rec, visible: false };
    const stripe = dep.stripe();
    const abonnement = id.startsWith('sub_');
    let ouvertes; let abo; let client; let charges; let payees;
    try {
      [ouvertes, abo, client, charges, payees] = await Promise.all([
        abonnement ? require('./regler').trier(stripe, id).then((x) => x.aPayer) : [],
        abonnement ? stripe.subscriptions.retrieve(id) : null,
        c.stripeCustomerId ? stripe.customers.retrieve(c.stripeCustomerId) : null,
        c.stripeCustomerId ? stripe.charges.list({ customer: c.stripeCustomerId, limit: 100 }).then((x) => x.data) : [],
        abonnement ? stripe.invoices.list({ subscription: id, status: 'paid', limit: 100 }).then((x) => x.data) : [],
      ]);
    } catch (e) {
      dep.logger.warn(`Réclamation ${id} : Stripe illisible`, e.message);
      throw erreur('unavailable', 'Stripe ne répond pas : la somme due ne peut pas être lue. Réessayez dans un instant.');
    }
    const mois = ouvertes.map((f) => {
      const periode = ((f.lines && f.lines.data) || []).map((l) => l.period).filter((p) => p && p.end > p.start).sort((x, y) => (y.end - y.start) - (x.end - x.start))[0];
      return { montant: f.amount_due, numero: f.number || null, le: (f.created || 0) * 1000, du: periode ? periode.start * 1000 : null, au: periode ? periode.end * 1000 : null };
    });
    const mat = materiel(c);
    const totalMois = mois.reduce((t, m) => t + m.montant, 0);
    const refusees = charges.filter((x) => x.status === 'failed' && x.failure_code).sort((x, y) => y.created - x.created);
    const tablettes = await dep.db().collection('stock').where('commande', '==', id).get();
    const tab = tablettes.docs.map((d) => d.data())[0] || null;
    // Injonction de payer : deux ans pour agir, à partir de la plus ancienne somme due.
    const premiers = [...mois.map((m) => m.le), mat ? ms(c.restitution.avant) : null].filter(Boolean);
    const deuxAns = premiers.length ? new Date(Math.min(...premiers)) : null;
    if (deuxAns) deuxAns.setUTCFullYear(deuxAns.getUTCFullYear() + 2);
    return {
      id, c, rec, visible: true, mois, totalMois, materiel: mat, total: totalMois + (mat ? mat.montant : 0),
      adresse: destinataire(c, client), gardee: tabletteGardee(c), tablette: tab ? { ref: tab.ref || null, numero: tab.numero || null, modele: tab.modele || null } : null,
      finLe: abo ? ((abo.ended_at || abo.canceled_at || 0) * 1000 || ms(c.resiliationLe)) : ms(c.resiliationLe),
      refus: refusees.length ? refusees[0].failure_code : null,
      moisPayes: payees.filter((f) => f.billing_reason === 'subscription_cycle' && f.amount_paid > 0).length,
      limiteLe: deuxAns ? deuxAns.getTime() : null,
    };
  }

  // Les autres responsables de la famille, avec leur numéro ; jamais les simples proches.
  async function responsables(c) {
    if (!c.fid) return [];
    const fam = await dep.db().doc(`families/${c.fid}`).get();
    if (!fam.exists) return [];
    const uids = await require('./responsables').responsablesActifs(dep.db(), c.fid, fam.data(), { logger: dep.logger });
    const fiches = await Promise.all(uids.map((u) => dep.db().doc(`families/${c.fid}/members/${u}`).get()));
    const chiffres = (t) => String(t || '').replace(/\D/g, '').slice(-9);
    return fiches.filter((f) => f.exists && f.get('telephone') && String(f.get('email') || '').toLowerCase() !== String(c.email || '').toLowerCase()
      && chiffres(f.get('telephone')) !== chiffres(c.telephone))
      .map((f) => ({ id: f.id, nom: f.get('name') || f.get('prenom') || 'Un responsable', telephone: f.get('telephone') }));
  }

  async function lire(id) {
    const d = await dossier(id);
    if (!d.visible) return { visible: false };
    const { c, rec } = d;
    return {
      visible: true, nom: c.nom || c.email || '', telephone: c.telephone || null, total: d.total, siRendu: d.materiel && d.materiel.rendable ? d.totalMois : null,
      totalMois: d.totalMois, materiel: d.materiel ? d.materiel.montant : 0, gardee: d.gardee, tablette: d.tablette && (d.tablette.ref || d.tablette.numero),
      adresse: d.adresse, adresseComplete: adresseComplete(d.adresse), villeTribunal: rec.villeTribunal || null, limiteLe: d.limiteLe,
      destinataire: (c.livraison && c.livraison.destinataire) || null, responsables: await responsables(c).catch(() => []),
      appels: (rec.appels || []).map(({ le, qui, nom, resultat }) => ({ le, qui, nom, resultat })),
      lettre: rec.lettre ? { le: rec.lettre.le, numero: rec.lettre.numero || null, resultat: rec.lettre.resultat || null, resultatLe: rec.lettre.resultatLe || null } : null,
      plainte: rec.plainte ? { le: rec.plainte.le } : null, tribunal: rec.tribunal ? { le: rec.tribunal.le } : null, ferme: rec.ferme ? { le: rec.ferme.le, motif: rec.ferme.motif } : null,
      suitesLe: suitesLe(rec), avis: avis({ rec, refus: d.refus, moisPayes: d.moisPayes, total: d.total }),
    };
  }

  function refusSuites(d, quoi, maintenant = Date.now()) {
    const le = suitesLe(d.rec);
    if (!le) throw erreur('failed-precondition', 'Envoyez d\'abord la lettre recommandée.');
    if (maintenant < le) throw erreur('failed-precondition', 'Les 15 jours laissés par la lettre ne sont pas passés.');
    if (quoi === 'plainte' && !d.gardee) throw erreur('failed-precondition', 'La tablette n\'est plus chez le client : pas de plainte.');
  }

  async function document(id, quoi) {
    if (!['lettre', 'plainte', 'tribunal'].includes(quoi)) throw erreur('invalid-argument', 'Document inconnu.');
    const d = await dossier(id);
    if (!d.visible || (!d.total && quoi !== 'plainte')) throw erreur('failed-precondition', 'Il n\'y a plus rien à réclamer à ce client.');
    if (!adresseComplete(d.adresse)) throw erreur('failed-precondition', 'L\'adresse du client n\'est pas complète : corrigez-la d\'abord.');
    if (quoi !== 'lettre') {
      refusSuites(d, quoi);
      if (!d.rec.villeTribunal) throw erreur('failed-precondition', 'Notez d\'abord la ville du tribunal.');
    }
    const octets = await require('./reclamation-pdf').faire(quoi, d, Date.now());
    const noms = { lettre: 'Lettre recommandée', plainte: 'Plainte', tribunal: 'Demande au tribunal' };
    return { contenu: Buffer.from(octets).toString('base64'), type: 'application/pdf', nom: `${noms[quoi]} ${[d.adresse.prenom, d.adresse.nom].filter(Boolean).join(' ')}.pdf` };
  }

  // Un geste noté. La transaction relit la réclamation : deux appuis ou deux onglets n'écrivent pas deux fois.
  async function noter(id, data, qui) {
    const maintenant = Date.now();
    const quoi = data.quoi;
    let d = null;
    if (['lettre', 'plainte', 'tribunal'].includes(quoi)) {
      d = await dossier(id);
      if (!d.visible) throw erreur('failed-precondition', 'Il n\'y a plus rien à réclamer à ce client.');
      if (quoi !== 'lettre') refusSuites(d, quoi);
    }
    const nomme = quoi === 'appel' && data.qui !== 'payeur'
      ? (await responsables((await ref(id).get()).data() || {})).find((r) => r.id === data.qui) : null;
    if (quoi === 'appel' && data.qui !== 'payeur' && !nomme) throw erreur('invalid-argument', 'Personne inconnue.');
    return dep.db().runTransaction(async (tx) => {
      const snap = await tx.get(ref(id));
      if (!snap.exists) throw erreur('not-found', 'Commande introuvable.');
      const c = snap.data();
      if (!concernee(c)) throw erreur('failed-precondition', 'Il n\'y a plus rien à réclamer à ce client.');
      const rec = { ...(c.reclamation || {}) };
      const plus = {};
      if (quoi === 'appel') {
        if (!['joint', 'sans-reponse'].includes(data.resultat)) throw erreur('invalid-argument', 'Réponse manquante.');
        const nom = nomme ? nomme.nom : c.nom || null;
        const dernier = (rec.appels || []).filter((a) => a.qui === data.qui).slice(-1)[0];
        if (dernier && dernier.resultat === data.resultat && maintenant - dernier.le < 60e3) return { ok: true, deja: true };
        rec.appels = [...(rec.appels || []), { le: maintenant, qui: data.qui, nom, resultat: data.resultat, par: qui }].slice(-20);
        // L'appel au client se lit aussi dans ses échanges, comme ceux de l'impayé.
        if (!nomme) plus.relances = [...(c.relances || []), { le: maintenant, moyen: 'appel', par: qui, resultat: data.resultat }].slice(-20);
      } else if (quoi === 'lettre') {
        if (rec.lettre && rec.lettre.resultat !== 'inconnu') return { ok: true, deja: true };
        if (rec.lettre) rec.anciennesLettres = [...(rec.anciennesLettres || []), rec.lettre].slice(-5);
        rec.lettre = { le: maintenant, montant: d.total, numero: texte(data.numero, 40) || null, par: qui };
      } else if (quoi === 'resultat') {
        if (!rec.lettre) throw erreur('failed-precondition', 'La lettre n\'est pas encore notée envoyée.');
        if (!RESULTATS[data.resultat]) throw erreur('invalid-argument', 'Résultat inconnu.');
        const le = Number(data.le) || maintenant;
        if (le > maintenant || le < rec.lettre.le - JOUR) throw erreur('invalid-argument', 'La date doit être entre l\'envoi de la lettre et aujourd\'hui.');
        rec.lettre = { ...rec.lettre, resultat: data.resultat, resultatLe: le };
      } else if (quoi === 'plainte' || quoi === 'tribunal') {
        if (rec[quoi]) return { ok: true, deja: true };
        rec[quoi] = { le: maintenant, par: qui, ...(quoi === 'tribunal' ? { montant: d.total } : {}) };
      } else if (quoi === 'annuler') {
        // Notée par erreur : la dernière étape envoyée redevient à faire.
        const derniere = ['lettre', 'plainte', 'tribunal'].filter((k) => rec[k]).sort((a, b) => rec[b].le - rec[a].le)[0];
        if (!derniere) throw erreur('failed-precondition', 'Aucune étape à annuler.');
        delete rec[derniere];
      } else if (quoi === 'fermer') {
        if (!['regle', 'abandon'].includes(data.motif)) throw erreur('invalid-argument', 'Raison manquante.');
        rec.ferme = { le: maintenant, motif: data.motif, par: qui };
      } else if (quoi === 'rouvrir') {
        delete rec.ferme;
      } else if (quoi === 'adresse') {
        const a = data.adresse || {};
        const propre = { prenom: texte(a.prenom, 60), nom: texte(a.nom, 60), ligne1: texte(a.ligne1, 80), ligne2: texte(a.ligne2, 80), cp: texte(a.cp, 5), ville: texte(a.ville, 60) };
        if (!adresseComplete(propre)) throw erreur('invalid-argument', 'Il faut le nom, l\'adresse, un code postal à 5 chiffres et la ville.');
        rec.adresse = propre;
      } else if (quoi === 'tribunal-ville') {
        rec.villeTribunal = texte(data.ville, 60) || null;
      } else throw erreur('invalid-argument', 'Action inconnue.');
      tx.update(snap.ref, { reclamation: rec, ...plus });
      return { ok: true };
    });
  }

  async function gerer(data, qui) {
    const d = data || {};
    const id = typeof d.commande === 'string' && /^[A-Za-z0-9_-]{3,100}$/.test(d.commande) ? d.commande : null;
    if (!id) throw erreur('invalid-argument', 'Commande manquante.');
    if (d.action === 'lire') return lire(id);
    if (d.action === 'document') return document(id, d.quoi);
    if (d.action === 'noter') { await noter(id, d, qui); return lire(id); }
    throw erreur('invalid-argument', 'Action inconnue.');
  }
  return { gerer, dossier };
}

// Pour la liste des commandes de l'admin : ce qu'il y a à faire, sans les détails ni les noms des proches.
const resume = (c, maintenant = Date.now()) => (concernee(c) ? { prochaine: prochaine(c, maintenant), ferme: !!(c.reclamation && c.reclamation.ferme) } : null);

module.exports = { brancher, concernee, tabletteGardee, materiel, suitesLe, prochaine, avis, destinataire, adresseComplete, resume, DELAI_JOURS };
