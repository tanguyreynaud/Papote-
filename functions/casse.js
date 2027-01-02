// Matériel rendu cassé à la fin de l'abonnement (Tanguy 11/11 et 17/12 ; conditions de vente, article 9).
//
// Les conditions de vente promettent : un élément n'est facturé cassé que dans les cas listés (CAS), constatés au
// retour et montrés en photo par e-mail AVANT tout prélèvement ; le client peut contester sous 14 jours après les
// photos. Montants : tablette 130 €, chargeur 5 €, câble 5 € (abonnement.js, PRIX_MATERIEL). La carte SIM n'est jamais
// « cassée » (seulement non rendue, tabletteRendue).
//
// Parcours (commandes/{id}.casse) :
//   1. L'admin, sur la commande dont le retour est enregistré (restitution « rendue », ou colis reçu avec un élément
//      manquant pas encore payé : « echec » avec recueLe, 24/12), touche « Facturer la casse »,
//      coche le ou les cas et ajoute 1 à 3 photos (gestionCasse, action « annoncer »). Les photos sont rangées dans
//      gestion/casses/{commande}/ (aucune règle Storage ne les ouvre : seuls le serveur et l'admin).
//   2. Le client reçoit un e-mail calme : les photos (jointes, affichées dans l'e-mail), le montant, la date du
//      prélèvement (14 jours après) et un lien « Je ne suis pas d'accord » (mapapote.fr/casse, page casse.html).
//      Rien n'est noté « annoncée » tant que l'e-mail n'est pas parti : jamais de prélèvement sans cet e-mail.
//   3. Contestation (le lien, ou une réponse à l'e-mail que Tanguy note dans l'admin) : rien ne sera prélevé tout
//      seul, Tanguy est prévenu (e-mail + « À faire »). Il appelle le client puis « Annuler » ou « Prélever quand même ».
//   4. Sans contestation, la tâche du matin (restitutions, index.js) prélève une fois la date passée, puis un e-mail dit
//      ce qui a été prélevé. Refus de la banque : « À faire ». Contestation après le prélèvement : « À faire », Tanguy
//      peut rembourser.
// Jamais deux prélèvements : une tentative notée avant l'appel à Stripe (tenteLe), une marque « casse » sur le paiement,
// et après une réponse perdue on regarde d'abord chez Stripe (comme le matériel non rendu, index.js).
//
// Changement d'avis dans les 30 jours (Tanguy, 31/12 : « il faut tout leur faire payer ») : la somme à rendre n'est pas
// encore partie au retour de la tablette. « Revenu abîmé » la fait attendre (restitution.abimeeLe), puis l'annonce retire
// le prix de la casse de cette somme (casse.retenue) ; seul ce qui dépasse est prélevé 14 jours après, et ce qui reste à
// rendre part tout de suite. Annulée ou remboursée : la part retirée est rendue aussi. Casse jamais annoncée : tout est
// rendu tout seul ATTENTE_ANNONCE_JOURS après le retour.
//
// statut : envoi (e-mail en cours, rien d'annoncé), annoncee, contestee, prelevee, echec, annulee, remboursee.

const crypto = require('crypto');
const regles = require('./abonnement');

const JOUR = 24 * 60 * 60 * 1000;
const DELAI_CONTESTATION_JOURS = 14;
// Une tentative de prélèvement restée sans réponse : reprise au plus tôt une heure après (réponse de Stripe perdue).
const REPRISE_MS = 60 * 60 * 1000;
// Envoi de l'e-mail interrompu (serveur arrêté entre l'envoi et la note) : un nouvel « Facturer » est permis après 5 min.
const ENVOI_BLOQUE_MS = 5 * 60 * 1000;
const PHOTOS_MAX = 3;
const ATTENTE_ANNONCE_JOURS = 7;
const OCTETS_PHOTO_MAX = 4 * 1024 * 1024;

// Les cas des conditions de vente, mot pour mot (vitrine/cgv.html, article 9), et l'élément qu'ils concernent.
const CAS = {
  ecran: { element: 'tablette', texte: 'écran fissuré, brisé ou qui n\'affiche plus correctement après un choc' },
  coque: { element: 'tablette', texte: 'coque fendue, tordue ou enfoncée' },
  liquide: { element: 'tablette', texte: 'traces de liquide à l\'intérieur (oxydation)' },
  prise: { element: 'tablette', texte: 'prise de charge arrachée' },
  chargeur: { element: 'chargeur', texte: 'chargeur coupé ou écrasé' },
  cable: { element: 'cable', texte: 'câble coupé ou écrasé' },
};
const ELEMENTS = ['tablette', 'chargeur', 'cable'];

const casValides = (cas) => [...new Set(Array.isArray(cas) ? cas : [])].filter((c) => CAS[c]);
const elementsDe = (cas) => ELEMENTS.filter((e) => casValides(cas).some((c) => CAS[c].element === e));
const montantDe = (cas) => elementsDe(cas).reduce((t, e) => t + regles.PRIX_MATERIEL[e], 0);
const ms = (v) => (v == null ? null : typeof v.toMillis === 'function' ? v.toMillis() : typeof v === 'number' ? v : null);

// Part de la casse retirée de la somme à rendre (centimes), et ce qui reste à prélever.
const retenueDe = (c) => (c && !['annulee', 'remboursee'].includes(c.statut) ? c.retenue || 0 : 0);
const aPayer = (c) => Math.max(0, (c.montant || 0) - (c.retenue || 0));
// Tout ce qui est gardé sur la somme à rendre : éléments manquants (tabletteRendue) et casse.
const retenueTotale = (cmd) => ((cmd.restitution || {}).retenue || 0) + retenueDe(cmd.casse);
// Tablette revenue abîmée, somme à rendre pas encore partie : elle attend l'annonce de la casse.
const attendAnnonce = (cmd) => Boolean(cmd && cmd.restitution && cmd.restitution.abimeeLe && cmd.restitution.statut === 'rendue'
  && cmd.remboursement && cmd.remboursement.statut === 'au-retour');
const finAttente = (cmd) => ms(cmd.restitution.abimeeLe) + ATTENTE_ANNONCE_JOURS * JOUR;
const envoiEnCours = (c, maintenant) => Boolean(c && c.statut === 'envoi' && maintenant - (ms(c.le) || 0) < ENVOI_BLOQUE_MS);

// Pourquoi « Facturer la casse » n'est pas possible sur cette commande ('' si c'est possible).
function refusAnnonce(commande, cas, maintenant = Date.now()) {
  if (!commande) return 'Commande introuvable.';
  // Offerte, ou code promo à 100 % pour toujours : la casse n'est jamais facturée (regles.materielOffert).
  if (regles.materielOffert(commande)) return 'Commande offerte : rien n\'est jamais facturé.';
  const r = commande.restitution || {};
  if (r.statut !== 'rendue' && !(r.statut === 'echec' && r.recueLe)) return 'Enregistrez d\'abord le retour du matériel (« Matériel reçu ») : la casse se facture sur ce qui est revenu.';
  const choisis = casValides(cas);
  if (!choisis.length) return 'Cochez ce qui est cassé, parmi les cas des conditions de vente.';
  const manquants = r.manquants || [];
  const absent = elementsDe(choisis).find((e) => manquants.includes(e));
  if (absent) return absent === 'tablette' ? 'La tablette est notée manquante au retour : déjà facturée comme non rendue.'
    : `Le ${regles.NOMS_MATERIEL[absent]} est noté manquant au retour : déjà facturé comme non rendu.`;
  const c = commande.casse;
  if (c && c.statut === 'envoi' && maintenant - (ms(c.le) || 0) < ENVOI_BLOQUE_MS) return 'L\'e-mail au client est en train de partir, un instant.';
  if (c && !['annulee', 'envoi'].includes(c.statut)) return 'Une casse est déjà en cours sur cette commande.';
  if (!commande.email) return 'Pas d\'adresse e-mail pour ce client : il doit être prévenu avant, rien n\'est facturé.';
  return '';
}

const empreinte = (jeton) => crypto.createHash('sha256').update(String(jeton)).digest('hex');
const delaiPasse = (c, maintenant) => (ms(c.prelevementLe) || Infinity) <= maintenant;

// Ce qui empêche le prélèvement AUTOMATIQUE (cmd = la commande entière) : e-mail de casse rejeté par la boîte du client
// (courriels-perdus.js note mailErreurLe), ou décès (rien n'est prélevé tout seul, Tanguy 09/12). L'admin décide.
function bloqueAuto(c, cmd) {
  if (!c || !cmd) return '';
  const erreurLe = ms(cmd.mailErreurLe);
  if (erreurLe && erreurLe >= (ms(c.mailLe) || Infinity)) return 'mail';
  if (cmd.restitution && cmd.restitution.deuilAVoirLe) return 'deuil';
  return '';
}

// Prélèvement automatique dû (tâche du matin) : annoncée, e-mail parti et pas rejeté, 14 jours passés, pas contestée,
// pas déjà en cours.
function aPrelever(c, maintenant = Date.now(), cmd = null) {
  if (!c || c.statut !== 'annoncee' || c.contesteeLe || !ms(c.mailLe)) return false;
  if (!delaiPasse(c, maintenant) || bloqueAuto(c, cmd)) return false;
  return !c.tenteLe || maintenant - ms(c.tenteLe) >= REPRISE_MS;
}

// Ce que l'admin peut faire selon le statut (le serveur revérifie chaque action).
// « Prélever » jamais avant la date écrite dans l'e-mail : le client a jusque-là pour contester.
function actionsPermises(c, maintenant = Date.now(), cmd = null) {
  if (!c) return [];
  const enCours = c.tenteLe && maintenant - ms(c.tenteLe) < REPRISE_MS;
  const date = delaiPasse(c, maintenant);
  switch (c.statut) {
    case 'annoncee': return enCours ? [] : ['contestee', ...(date && bloqueAuto(c, cmd) ? ['prelever'] : []), 'annuler'];
    case 'contestee': return enCours ? [] : [...(date ? ['prelever'] : []), 'annuler'];
    case 'echec': return enCours ? [] : ['prelever', 'annuler'];
    case 'prelevee': return c.contesteeLe && !c.contestationVueLe ? ['rembourser', 'garder'] : ['rembourser'];
    case 'envoi': return maintenant - (ms(c.le) || 0) >= ENVOI_BLOQUE_MS ? ['annuler'] : [];
    default: return [];
  }
}

// Lignes « À faire » de l'admin ({ texte, commande }, gestionDonnees et le récap du lundi) : seulement ce que Tanguy doit
// faire lui-même. commandes : [{ id, nom, email, casse }].
function lignesAFaire(commandes, maintenant = Date.now()) {
  const lignes = [];
  for (const cmd of commandes || []) {
    const c = cmd.casse;
    const qui = cmd.nom || cmd.email || 'le client';
    if (attendAnnonce(cmd) && !envoiEnCours(c, maintenant)) {
      lignes.push({ texte: `Tablette de ${qui} revenue abîmée : « Facturer la casse » sur sa commande avant le ${new Date(finAttente(cmd)).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }).replace(/^1 /, '1er ')}, sinon il est remboursé en entier ce jour-là`, commande: cmd.id });
    }
    if (!c) continue;
    const bloque = c.statut === 'annoncee' ? bloqueAuto(c, cmd) : '';
    if (bloque === 'mail') lignes.push({ texte: `Casse de ${qui} : l'e-mail avec les photos n'est pas arrivé, rien ne sera prélevé tout seul ; le joindre, puis « Annuler » et recommencer avec la bonne adresse`, commande: cmd.id });
    else if (bloque === 'deuil') lignes.push({ texte: `Casse de ${qui} après un décès : rien ne sera prélevé tout seul ; « Prélever » (après la date) ou « Annuler » sur sa commande`, commande: cmd.id });
    else if (c.statut === 'contestee') lignes.push({ texte: `Casse contestée par ${qui} : l'appeler, puis « Prélever quand même » (pas avant la date de l'e-mail) ou « Annuler » sur sa commande (rien n'est prélevé d'ici là)`, commande: cmd.id });
    else if (c.statut === 'echec') lignes.push({ texte: `Casse non prélevée pour ${qui} (${c.erreur || 'banque'}) : voir avec le client, puis « Prélever » ou « Annuler » sur sa commande`, commande: cmd.id });
    else if (c.statut === 'prelevee' && c.contesteeLe && !c.contestationVueLe) lignes.push({ texte: `Casse contestée par ${qui} après le prélèvement : l'appeler, puis « Rembourser » ou « Garder » sur sa commande`, commande: cmd.id });
    else if (c.statut === 'envoi' && maintenant - (ms(c.le) || 0) >= ENVOI_BLOQUE_MS) lignes.push({ texte: `Casse de ${qui} : e-mail au client pas confirmé, rien ne sera prélevé ; « Annuler » sur sa commande puis recommencer`, commande: cmd.id });
  }
  return lignes;
}

// Résumé pour l'admin (gestionDonnees) : jamais le jeton du lien de contestation.
function resume(c, maintenant = Date.now(), cmd = null) {
  if (!c) return null;
  return {
    statut: c.statut || null, cas: casValides(c.cas), elements: c.elements || elementsDe(c.cas), montant: c.montant || 0, retenue: c.retenue || 0, aPrelever: aPayer(c),
    photos: (c.photos || []).map((p) => p.chemin || p).filter((x) => typeof x === 'string'),
    annonceeLe: ms(c.mailLe) || null, prelevementLe: ms(c.prelevementLe) || null, contesteeLe: ms(c.contesteeLe) || null,
    contestation: c.contestation || null, contesteePar: c.contesteePar || null, preleveeLe: ms(c.preleveeLe) || null,
    annuleeLe: ms(c.annuleeLe) || null, rembourseeLe: ms(c.rembourseeLe) || null, erreur: c.erreur || null,
    enAttenteBanque: c.enAttenteBanque === true, note: c.note || null,
    bloque: bloqueAuto(c, cmd) || null, actions: actionsPermises(c, maintenant, cmd),
  };
}

const casEnTexte = (cas) => casValides(cas).map((c) => CAS[c].texte);
const DESCRIPTION = (elements) => {
  const accord = elements.length > 1 ? 's' : elements[0] === 'tablette' ? 'e' : '';
  return `Papote : ${elements.map((e) => regles.NOMS_MATERIEL[e]).join(', ')} rendu${accord} cassé${accord}, non rendu en bon état`;
};

// Photos reçues de l'admin (base64 JPEG, déjà réduites par la page) : 1 à 3, 4 Mo au plus chacune.
function lirePhotos(photos) {
  if (!Array.isArray(photos) || !photos.length) return { erreur: 'Ajoutez au moins une photo des dégâts : elle part dans l\'e-mail au client.' };
  if (photos.length > PHOTOS_MAX) return { erreur: `${PHOTOS_MAX} photos au plus.` };
  const octets = [];
  for (const p of photos) {
    const b = typeof p === 'string' ? Buffer.from(p.replace(/^data:image\/jpeg;base64,/, ''), 'base64') : null;
    if (!b || b.length < 100 || b[0] !== 0xff || b[1] !== 0xd8) return { erreur: 'Une photo n\'a pas pu être lue : reprenez-la.' };
    if (b.length > OCTETS_PHOTO_MAX) return { erreur: 'Une photo est trop lourde : reprenez-la.' };
    octets.push(b);
  }
  return { octets };
}

// Le serveur, branché par gestion.js et index.js. dep : { db, stripe, stockage, envoyer(a, contenu), prevenirPapote(titre,
// commandeId, detail), preleverMateriel, paiementDejaPasse, refusNet, repriseParLaBanque, mail, logger, FieldValue, HttpsError,
// payeNonRendu(id) : payé et pas encore rendu, finirRemboursement(id, { prevenir }) : rend ce qui n'est plus retenu }.
function brancher(dep) {
  const { db, mail, logger, FieldValue, HttpsError } = dep;
  const ref = (id) => db().doc(`commandes/${id}`);
  const erreur = (code, texte) => new HttpsError(code, texte);
  // Part retirée du remboursement à rendre (casse annulée ou remboursée) : notée « à rendre » avec le changement de statut,
  // puis rendue ; coupée au milieu, elle est reprise toute seule (reprendreCeQuiEstEnPlan, index.js).
  const aRendreAussi = (cmd) => (retenueDe(cmd.casse)
    ? { remboursement: { statut: 'au-retour', montant: retenueTotale(cmd) }, 'restitution.abimeeLe': FieldValue.delete() } : {});
  const rendre = (commande, options) => dep.finirRemboursement(commande, options)
    .catch((e) => logger.error(`Commande ${commande} : somme à rendre pas encore rendue, reprise plus tard`, e.message));
  // Une marque par annonce (une casse annulée puis refaite n'est jamais confondue avec la précédente).
  const marqueDe = (commande, c) => `casse-${commande}-${ms(c.mailLe) || 0}`;

  async function annoncer({ commande, cas, photos, note }, qui) {
    const lues = lirePhotos(photos);
    if (lues.erreur) throw erreur('invalid-argument', lues.erreur);
    const choisis = casValides(cas);
    const maintenant = Date.now();
    // Une seule annonce à la fois (double appui, deux onglets) : « envoi » noté avant l'e-mail.
    const cmd = await db().runTransaction(async (tx) => {
      const s = await tx.get(ref(commande));
      const refus = refusAnnonce(s.exists ? s.data() : null, choisis, maintenant);
      if (refus) throw erreur('failed-precondition', refus);
      tx.update(s.ref, { casse: { statut: 'envoi', le: maintenant, par: qui } });
      return s.data();
    });
    const elements = elementsDe(choisis);
    const montant = montantDe(choisis);
    const jeton = crypto.randomBytes(16).toString('hex');
    // Changement d'avis : ce qui est encore à rendre, lu chez Stripe (un mois payé entre-temps compte, un paiement repris
    // par la banque non).
    let retenue = 0;
    let rendu = 0;
    if (attendAnnonce(cmd)) {
      try {
        const reste = Math.max(0, await dep.payeNonRendu(commande) - (cmd.restitution.retenue || 0));
        retenue = Math.min(montant, reste);
        rendu = reste - retenue;
      } catch (e) {
        await ref(commande).update({ casse: FieldValue.delete() }).catch(() => null);
        throw erreur('unavailable', `Stripe ne répond pas (${e.message}) : rien n'est envoyé ni facturé. Réessayez dans un instant.`);
      }
    }
    let chemins;
    try {
      chemins = [];
      for (let i = 0; i < lues.octets.length; i++) {
        const chemin = `gestion/casses/${commande}/photo-${i + 1}-${maintenant}.jpg`;
        await dep.stockage().file(chemin).save(lues.octets[i], { contentType: 'image/jpeg', resumable: false });
        chemins.push(chemin);
      }
    } catch (e) {
      await ref(commande).update({ casse: FieldValue.delete() }).catch(() => null);
      throw erreur('unavailable', `Les photos n'ont pas pu être rangées (${e.message}) : rien n'est envoyé ni facturé. Réessayez.`);
    }
    const prelevementLe = maintenant + DELAI_CONTESTATION_JOURS * JOUR;
    try {
      await dep.envoyer(cmd.email, {
        ...mail.casseAnnoncee({
          nom: cmd.nom, montant, elements, cas: casEnTexte(choisis), date: prelevementLe,
          lien: mail.lienContesterCasse(commande, jeton), photos: lues.octets.length, precision: note ? String(note).slice(0, 300) : '',
          retenue, rendu, manque: attendAnnonce(cmd) && cmd.restitution.retenue ? { noms: (cmd.restitution.manquants || []).map((m) => regles.NOMS_MATERIEL[m] || m), montant: cmd.restitution.retenue } : null,
        }),
        attachments: lues.octets.map((o, i) => ({ filename: `photo-${i + 1}.jpg`, content: o, contentType: 'image/jpeg', cid: `casse-${i + 1}@papote` })),
      });
    } catch (e) {
      await ref(commande).update({ casse: FieldValue.delete() }).catch(() => null);
      throw erreur('unavailable', `L'e-mail au client n'est pas parti (${e.message}) : rien n'est annoncé ni prélevé. Réessayez dans un instant.`);
    }
    await ref(commande).update({ casse: {
      statut: 'annoncee', cas: choisis, elements, montant, photos: chemins.map((chemin) => ({ chemin })),
      mailLe: maintenant, prelevementLe, jetonEmpreinte: empreinte(jeton), par: qui, le: maintenant, ...(note ? { note: String(note).slice(0, 500) } : {}),
      ...(retenue ? { retenue } : {}),
    }, ...(attendAnnonce(cmd) ? { 'restitution.abimeeLe': FieldValue.delete() } : {}) });
    if (attendAnnonce(cmd)) await rendre(commande);
    logger.info(`Commande ${commande} : casse annoncée (${montant / 100} €${retenue ? `, dont ${retenue / 100} € retirés du remboursement` : ''}), prélèvement le ${new Date(prelevementLe).toISOString().slice(0, 10)} sauf contestation.`);
    return { ok: true, montant, retenue, rendu, prelevementLe };
  }

  // Contestation : depuis le lien de l'e-mail (par « client ») ou notée par l'admin après une réponse du client.
  async function contester(commande, { jeton = null, message = '', par = 'client' } = {}) {
    const maintenant = Date.now();
    const r = await db().runTransaction(async (tx) => {
      const s = await tx.get(ref(commande));
      const c = s.exists ? s.get('casse') : null;
      if (!c || (jeton !== null && (!c.jetonEmpreinte || c.jetonEmpreinte !== empreinte(jeton)))) return { inconnu: true };
      if (['annulee', 'remboursee'].includes(c.statut)) return { statut: c.statut };
      if (c.statut === 'envoi') return { inconnu: true };
      // Prélèvement en train de partir : la contestation est notée, la page dit « déjà prélevé » (remboursé si erreur).
      const enCours = c.tenteLe && maintenant - ms(c.tenteLe) < REPRISE_MS;
      if (c.contesteeLe) {
        // Un nouveau message du client est gardé (et Tanguy prévenu), jamais perdu.
        if (!message || String(message).slice(0, 1000) === c.contestation) return { statut: c.statut, deja: true };
        tx.update(s.ref, { 'casse.contestation': String(message).slice(0, 1000), 'casse.contestationVueLe': FieldValue.delete() });
        return { statut: enCours ? 'prelevee' : c.statut, nom: s.get('nom') || s.get('email') || commande, montant: c.montant, encore: true };
      }
      tx.update(s.ref, {
        'casse.contesteeLe': maintenant, 'casse.contesteePar': par,
        ...(message ? { 'casse.contestation': String(message).slice(0, 1000) } : {}),
        ...(c.statut === 'annoncee' && !enCours ? { 'casse.statut': 'contestee' } : {}),
      });
      if (enCours) return { statut: 'prelevee', nom: s.get('nom') || s.get('email') || commande, montant: c.montant };
      return { statut: c.statut === 'annoncee' ? 'contestee' : c.statut, nom: s.get('nom') || s.get('email') || commande, montant: c.montant };
    });
    if (r.inconnu || r.deja || !r.nom) return r;
    if (par === 'client') {
      await dep.prevenirPapote(`Casse contestée par ${r.nom}`, commande, [
        r.statut === 'prelevee' ? 'Le prélèvement est déjà passé : l\'appeler, puis « Rembourser » ou « Garder » sur sa commande.'
          : 'Rien ne sera prélevé tout seul : l\'appeler, puis « Prélever quand même » ou « Annuler » sur sa commande.',
        message ? `Son message : « ${String(message).slice(0, 1000)} »` : 'Pas de message.',
      ]);
    }
    return { ok: true, statut: r.statut };
  }

  // manuel : « Prélever (quand même) » de l'admin, sur une casse contestée ou refusée par la banque.
  async function prelever(commande, { manuel = false, qui = 'automatique' } = {}) {
    const maintenant = Date.now();
    const essai = await db().runTransaction(async (tx) => {
      const s = await tx.get(ref(commande));
      const c = s.exists ? s.get('casse') : null;
      const cmd = s.exists ? s.data() : null;
      const permis = manuel ? c && actionsPermises(c, maintenant, cmd).includes('prelever') : aPrelever(c, maintenant, cmd);
      if (!permis) {
        if (manuel && c && c.tenteLe && maintenant - ms(c.tenteLe) < REPRISE_MS) throw erreur('failed-precondition', 'Un prélèvement est déjà en cours : rechargez la page dans une heure.');
        if (manuel && c && ['annoncee', 'contestee'].includes(c.statut) && !delaiPasse(c, maintenant)) {
          throw erreur('failed-precondition', `Pas avant le ${new Date(ms(c.prelevementLe)).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }).replace(/^1 /, '1er ')} : l'e-mail promet au client qu'il a jusque-là pour répondre.`);
        }
        if (manuel) throw erreur('failed-precondition', 'Cette casse ne peut pas être prélevée maintenant : rechargez la page.');
        return null;
      }
      const n = (c.essai || 0) + 1;
      tx.update(s.ref, { 'casse.tenteLe': maintenant, 'casse.essai': n, ...(manuel ? { 'casse.prelevePar': qui } : {}) });
      return { n, c, email: s.get('email'), nom: s.get('nom') };
    });
    if (!essai) return null;
    const { c } = essai;
    // Tout est déjà retiré du remboursement (chargeur, câble) : rien à demander à la banque, ni à redire au client.
    if (!aPayer(c)) {
      await ref(commande).update({ 'casse.statut': 'prelevee', 'casse.preleveeLe': maintenant, 'casse.tenteLe': FieldValue.delete() });
      return { ok: true, paiement: null };
    }
    const marque = marqueDe(commande, c);
    // Toujours regarder chez Stripe d'abord ; si Stripe ne répond pas, on ne prélève pas (jamais deux fois).
    let paiement;
    try {
      paiement = await dep.paiementDejaPasse(commande, marque, 'casse');
    } catch (e) {
      logger.warn(`Commande ${commande} : Stripe illisible avant la casse (${e.message}), nouvel essai dans une heure au plus tôt.`);
      if (manuel) throw erreur('unavailable', `Stripe ne répond pas (${e.message}) : rien n'est prélevé. Réessayez dans une heure.`);
      return { incertain: true };
    }
    if (!paiement) {
      try {
        // Clé propre à chaque essai : après un vrai refus, Stripe doit retenter.
        paiement = await dep.preleverMateriel(commande, aPayer(c), DESCRIPTION(c.elements || ['tablette']), `${marque}-${essai.n}`, { casse: marque });
      } catch (e) {
        const net = dep.refusNet(e) || (e && e.statusCode >= 400 && e.statusCode < 500);
        if (!net) {
          paiement = await dep.paiementDejaPasse(commande, marque, 'casse').catch(() => null);
          if (!paiement) {
            logger.warn(`Commande ${commande} : pas de réponse claire de Stripe pour la casse (${e.message}), nouvel essai dans une heure au plus tôt.`);
            if (manuel) throw erreur('unavailable', `Pas de réponse claire de Stripe (${e.message}) : rien n'est noté. Réessayez dans une heure : Papote regarde d'abord chez Stripe et ne prélève jamais deux fois.`);
            return { incertain: true };
          }
        } else {
          await ref(commande).update({ 'casse.statut': 'echec', 'casse.erreur': e.message, 'casse.tenteLe': FieldValue.delete(), 'casse.echecLe': maintenant });
          await dep.prevenirPapote(`Casse non prélevée : ${essai.nom || essai.email || commande}`, commande,
            [`La banque n'a pas accepté ${mail.euros(aPayer(c))} (${e.message}).`, 'Voir avec le client, puis « Prélever » ou « Annuler » sur sa commande.']);
          if (manuel) throw erreur('failed-precondition', `Prélèvement de ${mail.euros(aPayer(c))} non autorisé par la banque (${e.message}).`);
          return { echec: true };
        }
      }
    }
    await ref(commande).update({
      'casse.statut': 'prelevee', 'casse.paiement': paiement.id, 'casse.preleveeLe': maintenant, 'casse.tenteLe': FieldValue.delete(),
      'casse.erreur': FieldValue.delete(), ...(paiement.status === 'processing' ? { 'casse.enAttenteBanque': true } : {}),
    });
    if (essai.email) {
      await dep.envoyer(essai.email, mail.cassePrelevee({ nom: essai.nom, montant: aPayer(c), retenue: c.retenue || 0, elements: c.elements || ['tablette'] }))
        .catch((e) => logger.error(`Commande ${commande} : e-mail « casse prélevée » non parti`, e.message));
    }
    logger.info(`Commande ${commande} : casse prélevée (${aPayer(c) / 100} €, ${paiement.id}).`);
    return { ok: true, paiement: paiement.id };
  }

  // Tâche du matin (restitutions, index.js) : chaque casse annoncée dont les 14 jours sont passés.
  async function preleverDues() {
    const maintenant = Date.now();
    const snap = await db().collection('commandes').where('casse.statut', '==', 'annoncee').get();
    const bilan = { preleves: 0, echecs: 0 };
    for (const d of snap.docs) {
      if (!aPrelever(d.get('casse'), maintenant, d.data())) continue;
      try {
        const r = await prelever(d.id);
        if (r && r.ok) bilan.preleves += 1;
        if (r && r.echec) bilan.echecs += 1;
      } catch (e) {
        logger.error(`Commande ${d.id} : prélèvement de la casse en erreur`, e.message);
      }
    }
    return bilan;
  }

  // Tâche du matin aussi : revenue abîmée, casse jamais annoncée. Le client récupère son argent.
  async function rendreOubliees() {
    const maintenant = Date.now();
    const snap = await db().collection('commandes').where('restitution.abimeeLe', '<=', maintenant - ATTENTE_ANNONCE_JOURS * JOUR).get();
    for (const d of snap.docs) {
      const libre = await db().runTransaction(async (tx) => {
        const cmd = (await tx.get(ref(d.id))).data();
        if (!attendAnnonce(cmd) || envoiEnCours(cmd.casse, maintenant)) return false;
        tx.update(ref(d.id), { 'restitution.abimeeLe': FieldValue.delete() });
        return true;
      });
      if (libre) await rendre(d.id, { prevenir: true });
    }
  }

  async function annuler(commande, qui) {
    const maintenant = Date.now();
    // Un essai de prélèvement a eu lieu sans réponse claire : regarder chez Stripe avant de dire au client « rien ».
    const avant = (await ref(commande).get()).get('casse');
    if (avant && (avant.essai > 0 || avant.tenteLe) && ['annoncee', 'contestee', 'echec'].includes(avant.statut)) {
      let passe;
      try {
        passe = await dep.paiementDejaPasse(commande, marqueDe(commande, avant), 'casse');
      } catch (e) {
        throw erreur('unavailable', `Stripe ne répond pas (${e.message}) : rien n'est annulé. Réessayez dans un instant.`);
      }
      if (passe) {
        await ref(commande).update({
          'casse.statut': 'prelevee', 'casse.paiement': passe.id, 'casse.preleveeLe': maintenant, 'casse.tenteLe': FieldValue.delete(),
          'casse.erreur': FieldValue.delete(), ...(passe.status === 'processing' ? { 'casse.enAttenteBanque': true } : {}),
        });
        throw erreur('failed-precondition', 'Le prélèvement était en fait passé chez Stripe : rechargez la page, puis « Rembourser » si besoin.');
      }
    }
    const r = await db().runTransaction(async (tx) => {
      const s = await tx.get(ref(commande));
      const c = s.exists ? s.get('casse') : null;
      if (!c) throw erreur('not-found', 'Aucune casse sur cette commande.');
      if (c.statut === 'annulee') return { deja: true };
      if (!actionsPermises(c, maintenant, s.data()).includes('annuler')) {
        throw erreur('failed-precondition', c.statut === 'prelevee' ? 'Déjà prélevée : utilisez « Rembourser ».' : 'Un prélèvement est en cours : rechargez la page dans une heure.');
      }
      tx.update(s.ref, { 'casse.statut': 'annulee', 'casse.annuleeLe': maintenant, 'casse.annuleePar': qui, ...aRendreAussi(s.data()) });
      return { rendu: retenueDe(c), prevenir: c.statut !== 'envoi', email: s.get('email'), nom: s.get('nom') };
    });
    if (r.rendu) await rendre(commande);
    if (r.prevenir && r.email) {
      await dep.envoyer(r.email, mail.casseAnnulee({ nom: r.nom, rendu: r.rendu }))
        .catch((e) => logger.error(`Commande ${commande} : e-mail « casse annulée » non parti`, e.message));
    }
    return { ok: true, prevenu: !!(r.prevenir && r.email) };
  }

  async function rembourser(commande, qui) {
    const s = await ref(commande).get();
    const c = s.exists ? s.get('casse') : null;
    if (!c || c.statut !== 'prelevee' || (!c.paiement && aPayer(c))) throw erreur('failed-precondition', 'Aucune casse prélevée à rembourser sur cette commande.');
    let conteste = false;
    if (c.paiement) try {
      await dep.stripe().refunds.create({ payment_intent: c.paiement, reason: 'requested_by_customer', metadata: { commande, casse: `casse-${commande}` } },
        { idempotencyKey: `casse-rembourse-${commande}-${c.paiement}` });
    } catch (e) {
      // Contesté : la banque a déjà rendu la somme au client. Litige gagné ensuite : rendue à ce moment-là (rendreApresLitige).
      conteste = dep.repriseParLaBanque(e);
      // Déjà remboursé (depuis Stripe, ou écriture perdue après un remboursement réussi) : c'est fait, on le note.
      if (!conteste && !(e && (e.code === 'charge_already_refunded' || /already.*refunded|déjà remboursé/i.test(e.message || '')))) {
        throw erreur('unavailable', c.enAttenteBanque ? 'La banque n\'a pas encore confirmé le prélèvement : remboursement possible dans quelques jours.'
          : `Remboursement non fait par Stripe (${e.message}) : réessayez, ou remboursez depuis Stripe.`);
      }
    }
    await ref(commande).update({ 'casse.statut': 'remboursee', 'casse.rembourseeLe': Date.now(), 'casse.remboursePar': qui, ...(conteste ? { 'casse.repriseParBanque': true } : {}), ...aRendreAussi(s.data()) });
    if (retenueDe(c)) await rendre(commande);
    if (s.get('email')) {
      await dep.envoyer(s.get('email'), mail.casseRemboursee({ nom: s.get('nom'), montant: c.montant, retenue: c.retenue || 0 }))
        .catch((e) => logger.error(`Commande ${commande} : e-mail « casse remboursée » non parti`, e.message));
    }
    return { ok: true };
  }

  // Refus tardif de la banque (SEPA, quelques jours après) : stripeWebhook, paiementAPart.
  async function refusTardif(commande, paiementId, raison) {
    const s = await ref(commande).get();
    const c = s.exists ? s.get('casse') : null;
    if (!c || c.statut !== 'prelevee' || c.paiement !== paiementId) return false;
    await ref(commande).update({ 'casse.statut': 'echec', 'casse.erreur': raison || 'Prélèvement refusé par la banque', 'casse.echecLe': Date.now(), 'casse.enAttenteBanque': FieldValue.delete() });
    await dep.prevenirPapote(`Casse refusée par la banque : ${s.get('nom') || s.get('email') || commande}`, commande,
      [`La banque a refusé ${mail.euros(aPayer(c))} quelques jours après le prélèvement.`, 'Voir avec le client, puis « Prélever » ou « Annuler » sur sa commande.']);
    return true;
  }

  // gestionCasse (admin) : une action par appel.
  async function gerer(data, qui) {
    const d = data || {};
    const commande = typeof d.commande === 'string' && /^[A-Za-z0-9_-]{3,100}$/.test(d.commande) ? d.commande : null;
    if (!commande) throw erreur('invalid-argument', 'Commande manquante.');
    switch (d.action) {
      case 'annoncer': return annoncer({ commande, cas: d.cas, photos: d.photos, note: d.note }, qui);
      case 'contestee': {
        const r = await contester(commande, { message: typeof d.message === 'string' ? d.message : '', par: qui });
        if (r.inconnu) throw erreur('failed-precondition', 'Aucune casse annoncée sur cette commande.');
        return { ok: true, statut: r.statut };
      }
      case 'prelever': return prelever(commande, { manuel: true, qui });
      case 'annuler': return annuler(commande, qui);
      case 'rembourser': return rembourser(commande, qui);
      case 'garder': {
        const c = (await ref(commande).get()).get('casse');
        if (!c || c.statut !== 'prelevee' || !c.contesteeLe) throw erreur('failed-precondition', 'Rien à garder sur cette commande : rechargez la page.');
        await ref(commande).update({ 'casse.contestationVueLe': Date.now(), 'casse.contestationVuePar': qui });
        return { ok: true };
      }
      case 'photo': {
        const chemin = String(d.chemin || '');
        if (!new RegExp(`^gestion/casses/${commande}/photo-[1-3]-\\d{10,16}\\.jpg$`).test(chemin)) throw erreur('invalid-argument', 'Photo inconnue.');
        const [octets] = await dep.stockage().file(chemin).download();
        return { contenu: octets.toString('base64'), type: 'image/jpeg' };
      }
      default: throw erreur('invalid-argument', 'Action inconnue.');
    }
  }

  return { annoncer, contester, prelever, preleverDues, rendreOubliees, annuler, rembourser, refusTardif, gerer };
}

module.exports = {
  brancher, refusAnnonce, aPrelever, actionsPermises, lignesAFaire, resume, lirePhotos, casValides, elementsDe, montantDe, casEnTexte,
  attendAnnonce, retenueTotale, DESCRIPTION, CAS, ATTENTE_ANNONCE_JOURS, DELAI_CONTESTATION_JOURS, REPRISE_MS, ENVOI_BLOQUE_MS,
};
