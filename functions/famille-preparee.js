// Famille préparée dès la commande (Tanguy, 29/10 puis 05/11) : offre unique tout compris, la tablette part
// déjà reliée à sa famille.
//
//   creer            paiement reçu d'une commande du site : la famille est créée tout de suite, avec la commande,
//                    et celui qui a payé y est invité (e-mail de confirmation). Plus de recherche de la famille
//                    par l'e-mail du client : un ancien client qui recommande avait sa commande reliée à son
//                    ancienne famille (audit A14-1).
//   jumeler          la tablette affiche son code (pairings/{code} « waiting ») : si c'est la tablette reliée à
//                    une commande envoyée dont la famille est préparée, le serveur confirme lui-même le jumelage.
//                    La tablette entre dans sa famille sans que personne ne scanne (Sync.java : « confirmed »).
//                    Le QR code ne sert plus qu'aux anciennes commandes et aux tablettes sans commande.
//   jumelerCommande  remise en main propre : la tablette est déjà chez la personne et affiche son code ; il est
//                    confirmé tout de suite, sans attendre son code suivant (jusqu'à 15 min, 1 h en sommeil long :
//                    T-003 le 05/12). Pas pour un colis : la tablette voyage, éteinte dans le carton ; allumée chez
//                    Tanguy pendant la préparation, elle reste hors famille (sinon dite reçue au dépôt du colis,
//                    début de l'abonnement compris). Chez Mamie, son allumage écrit un code aussitôt.
//   tabletteARelier  la même chose dès que la fiche du stock reçoit sa commande, ou la commande sa famille ou sa
//                    remplaçante (Tanguy, 29/12) : une tablette déjà allumée y entre en quelques secondes. Avant, T-004,
//                    dont le code datait de 2 min avant sa famille, a attendu le suivant, un quart d'heure plus tard.
//   proprietaire     celui qui a payé (adresse de la commande, estLePayeur) entre dans sa famille préparée sans
//                    responsable : il le devient (avant le 09/12 : le premier proche entré, quel qu'il soit).
//   nommer           « Comment appelez-vous la personne ? » dans l'appli, la première fois.
//
// families/{fid}.installation = { etape: 'fini', preparee: true, commande } ; nomAChoisir: true tant que
// la famille porte le nom d'attente. La tablette ne montre donc jamais les écrans d'installation.

const { HttpsError } = require('firebase-functions/v2/https');
const { FieldValue, Timestamp } = require('firebase-admin/firestore');
const { regles: installation } = require('./installation');
const chezPapote = require('./chez-papote');
const { telNormalise } = require('./tel-unique');
const { enInstallation } = require('./suivi-installation');

// Tablette perdue ou hors service : jamais plus jumelée (même liste que gestion.js).
const ETATS_BLOQUES = ['perdue', 'hors-service'];
// Nom d'attente, jusqu'à ce que le responsable donne le vrai dans l'appli.
const NOM_D_ATTENTE = 'Votre proche';
// Délai laissé à la tablette pour écrire ses fiches membres (même valeur que installation.js).
const ENTREE_TABLETTE_MS = 20 * 60 * 1000;

// Commande du site qui reçoit une famille préparée (pure, testée) : ni abonnement pris dans l'appli
// (famille déjà connue), ni reprise, ni commande annulée, et pas déjà reliée.
function prepareePour(commande, meta = {}) {
  if (!commande || commande.fid) return false;
  if (meta.fid || meta.dejaInstallee === '1' || meta.reprise === '1') return false;
  if (commande.offerte || commande.expedition === 'annulee') return false;
  return true;
}

// La tablette de cette commande est-elle chez sa famille ? Famille préparée : la commande a son fid dès le
// paiement, c'est l'entrée de la tablette qui compte (tabletteRelieeLe). Avant : la commande reliée (pure, testée).
function tabletteDansLaFamille(commande) {
  if (!commande) return false;
  return commande.famillePreparee ? !!commande.tabletteRelieeLe : !!commande.fid;
}

// Seul celui qui a payé devient responsable tout seul (Tanguy, 09/12). Avant, c'était le premier entré : payeur jamais
// venu dans l'appli, la première personne à scanner le QR code de la tablette chez le proche (une aide à domicile)
// devenait responsable et pouvait gérer l'abonnement. On le reconnaît à l'adresse de sa fiche, qui est forcément
// l'adresse vérifiée de son compte (firestore.rules). Les autres attendent son accord, comme dans toute famille.
// Commande sans adresse (famille.proprietaireEmail vide) : comme avant, le premier entré. Pure, testée.
// Prénom tiré du nom donné au paiement (« Julie Martin » → « Julie »), pour le proposer dans « Vos informations »
// de l'appli. Pure, testée. Civilité sautée ; « MARTIN Julie » → « Julie » (le mot qui n'est pas tout en capitales) ;
// rien de sûr (un seul mot en capitales, une société, des chiffres) : '' et l'appli ne propose rien.
function prenomDuNom(nom) {
  const mots = String(nom || '').trim().split(/\s+/).filter((m) => !/^(m|mr|mme|mlle|monsieur|madame|dr)\.?$/i.test(m));
  if (!mots.length || mots.length > 4 || mots.some((m) => !/^[\p{L}\p{M}'’-]{2,30}$/u.test(m))) return '';
  const capitales = (m) => m === m.toUpperCase();
  const choisi = capitales(mots[0]) ? mots.find((m) => !capitales(m)) : mots[0];
  if (!choisi) return mots.length === 1 ? '' : mots[0].charAt(0) + mots[0].slice(1).toLowerCase();
  return choisi.charAt(0).toUpperCase() + choisi.slice(1);
}

function estLePayeur(famille, membre) {
  const payeur = String((famille && famille.proprietaireEmail) || '').trim().toLowerCase();
  if (!payeur) return true;
  return String((membre && membre.email) || '').trim().toLowerCase() === payeur;
}

// Cette tablette remplace-t-elle celle que la commande avait déjà chez le client (panne, casse, perte) ? Pure. Vrai aussi
// quand la première est tombée en panne avant d'entrer dans la famille (3e semaine jouée, 31/12) : sinon la remplaçante,
// allumée chez Papote, comptait comme arrivée chez le client.
function remplace(commande, stock) {
  const r = commande && commande.remplacement;
  return !!(r && r.nouvelle && r.nouvelle === stock);
}

// Que faire du code qu'une tablette vient d'afficher (pure, testée).
// fiche : sa fiche stock (ou null) ; commande : la commande de la fiche ; famille : la famille de la commande.
// → { etat: 'jumeler', fid } ou { etat: <raison de ne rien faire> }.
function decisionJumelage({ fiche, commande, famille }) {
  if (!fiche) return { etat: 'inconnue' };
  if (ETATS_BLOQUES.includes(fiche.etat)) return { etat: 'bloquee' };
  if (!fiche.commande || !commande) return { etat: 'sans-commande' };
  if (!commande.fid || !famille) return { etat: 'sans-famille' };
  if (!(famille.installation && famille.installation.preparee)) return { etat: 'pas-preparee' };
  // Pas avant le départ du colis : une tablette allumée chez Tanguy pendant la préparation reste hors famille.
  if (commande.expedition !== 'envoyee') return { etat: 'pas-envoyee' };
  // Retour déjà demandé avant que la tablette n'entre (annulée pendant que le colis roule ; Tanguy, 10/12) : elle
  // revient chez Papote sans entrer dans la famille.
  if (commande.restitution && commande.restitution.statut && !commande.tabletteRelieeLe) return { etat: 'retour-demande' };
  if (fiche.fid && fiche.fid !== commande.fid) return { etat: 'autre-famille' };
  return { etat: 'jumeler', fid: commande.fid };
}

// Cette modification d'une fiche du stock relie-t-elle la tablette à une commande (pures, testées) ?
const CHAMPS_LIEN = ['commande', 'serieAndroid'];
function ficheRelie(avant, apres) {
  if (!apres || !apres.commande || ETATS_BLOQUES.includes(apres.etat)) return false;
  return CHAMPS_LIEN.some((k) => ((avant && avant[k]) || null) !== (apres[k] || null));
}
// Et celle d'une commande partie : sa famille arrive, ou une remplaçante est choisie (notée après la fiche du stock).
function commandeRelie(avant, apres) {
  if (!apres || !apres.fid || apres.expedition !== 'envoyee') return false;
  const nouvelle = (c) => (c && c.remplacement && c.remplacement.nouvelle) || null;
  return ((avant && avant.fid) || null) !== apres.fid || (!!nouvelle(apres) && nouvelle(avant) !== nouvelle(apres));
}

// Code encore affiché par une tablette allumée (Sync.java : un nouveau code tous les quarts d'heure, toutes les
// heures après 24 h sans geste). Plus vieux, la tablette est éteinte : on attend son prochain code.
const CODE_FRAIS_MS = 65 * 60 * 1000;

const millis = (t) => (t && typeof t.toMillis === 'function' ? t.toMillis() : typeof t === 'number' ? t : 0);

// Le code à confirmer à la remise en main propre (pure, testée) : le dernier code écrit par la tablette (le seul qu'elle
// affiche, les anciens restent « waiting » sur le serveur), s'il est encore « waiting » et écrit au plus
// `fraicheurMs` avant `maintenant`. Déjà confirmé : elle est dans sa famille, rien à refaire (jamais un ancien code
// confirmé en plus). Un code vieux est celui d'une tablette éteinte depuis : il ne sert plus.
// codes : [{ id, data }] ; → l'élément choisi, ou null.
const creeLe = (p) => millis(p.createdAt) || (millis(p.expiresAt) ? millis(p.expiresAt) - 15 * 60 * 1000 : 0);
// Dernier code écrit, s'il attend encore (quel que soit son âge), ou null.
function dernierCode(codes) {
  const dates = (codes || []).filter((c) => c && c.data && creeLe(c.data) > 0);
  dates.sort((x, y) => creeLe(y.data) - creeLe(x.data));
  return dates[0] && dates[0].data.status === 'waiting' ? dates[0] : null;
}
function codeAuDepart(codes, maintenant, fraicheurMs = CODE_FRAIS_MS) {
  const dernier = dernierCode(codes);
  if (!dernier) return null;
  const quand = creeLe(dernier.data);
  return quand >= maintenant - fraicheurMs && quand <= maintenant + 5 * 60 * 1000 ? dernier : null;
}

// Tablette qui a internet (elle vient d'écrire son code) mais ne trouve pas sa famille (pure, testée) : ce qui manque,
// pour prévenir Papote tout de suite (M0 : au bout d'une minute, son écran propose « Recommencer » ou « Éteindre »).
// null : rien d'anormal, elle entre dans sa famille, ou elle est encore chez Papote (fiche du stock sans commande,
// commande pas encore partie : allumée pendant la préparation).
// → { cle (anti-doublon : une alerte par tablette et par commande), titre, detail } ou null.
const AU_STOCK = ['en-stock', 'preparee', 'a-reparer', 'revenue'];
function alerteSansFamille({ decision, p = {}, fiche = null, commande = null, serieConnue = false }) {
  const etat = decision && decision.etat;
  if (!etat || etat === 'jumeler' || etat === 'deja-pris' || etat === 'pas-envoyee' || etat === 'retour-demande') return null;
  if (etat === 'sans-commande' && AU_STOCK.includes(fiche && fiche.etat)) return null;
  if (['sans-famille', 'pas-preparee'].includes(etat) && commande && commande.expedition !== 'envoyee') return null;
  const ident = String(p.serie || p.tabletUid || '').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80);
  if (!ident) return null;
  const nom = (fiche && fiche.ref) || (p.serie ? `n° de série ${p.serie}` : `compte ${p.tabletUid}`);
  const client = commande ? ` (commande de ${commande.nom || commande.email || fiche.commande})` : '';
  const manques = {
    inconnue: serieConnue
      ? `son n° de série ${p.serie} est bien dans le stock, mais il n'est pas prouvé : la clé d'installation de la tablette n'est pas reliée à ce compte`
      : `aucune tablette du stock n'a le n° de série ${p.serie || '(non lu)'}`,
    bloquee: `elle est notée « ${fiche && fiche.etat} » dans le stock : elle n'entre plus dans aucune famille`,
    'sans-commande': 'sa fiche du stock n\'est reliée à aucune commande',
    'sans-famille': 'sa commande n\'a pas de famille (commande d\'avant la famille préparée au paiement)',
    'pas-preparee': 'la famille de sa commande n\'a pas été préparée à la commande (ancienne commande)',
    'autre-famille': 'sa fiche du stock la dit dans une autre famille que celle de sa commande',
  };
  const gestes = {
    inconnue: serieConnue
      ? 'Réinstallez-la sur le PC (Stocks et envois, « J\'installe une tablette »).'
      : 'Vérifiez le n° de série sur sa fiche dans Stock (ou ajoutez la tablette au stock).',
    bloquee: 'Retrouvée ? Changez son état dans Stock. Sinon, elle est peut-être entre de mauvaises mains.',
    'sans-commande': 'Reliez sa fiche à la commande du client dans Stock : allumée, elle entrera seule dans sa famille en quelques secondes.',
    'sans-famille': 'Appelez le client : seul Papote peut relier cette tablette à une famille.',
    'pas-preparee': 'Appelez le client : seul Papote peut relier cette tablette à une famille.',
    'autre-famille': 'Vérifiez dans Stock et sur la commande quelle famille elle doit servir.',
  };
  const manque = manques[etat] || etat;
  return {
    cle: `${ident}_${(fiche && fiche.commande) || (etat === 'inconnue' ? 'inconnue' : 'fiche-sans-commande')}`.slice(0, 200),
    titre: `Tablette connectée mais sans famille : ${nom}${client}`,
    detail: [
      gestes[etat] || 'Regardez sa fiche dans Stock.',
      `La tablette ${nom}${p.serie && fiche && fiche.ref ? ` (n° de série ${p.serie})` : ''} a internet et affiche son code, mais elle ne trouve pas sa famille : ${manque}.`,
      'Son écran propose « Recommencer » ou « Éteindre ».',
    ],
  };
}

// « Elle trouvera sa famille » (Préparer l'envoi, Tanguy 07/12 : « vérifier qu'elle est liée avant la mise en colis,
// pour être tranquille ») : avant de fermer le carton, on rejoue ce que le serveur fera à son allumage chez le client,
// comme si le colis était déjà parti. Rien n'est écrit : la tablette reste hors famille jusqu'au dépôt (sinon dite
// reçue chez Tanguy, abonnement lancé). Pure, testée.
//   code      dernier code encore affiché par la tablette (codeAuDepart) ou null : éteinte ou sans internet ;
//   trouvee   id de la fiche stock que le serveur reconnaît derrière ce code (ficheDeLaTablette) ou null ;
//   ficheId   la tablette choisie pour cette commande ; fiche, commande, famille : leurs données.
// → { ok, etat, message } ; ok seulement si elle entrerait dans la famille de CETTE commande.
function verdictAvantColis({ code, trouvee, ficheId, fiche, commande, famille }) {
  const non = (etat, message) => ({ ok: false, etat, message });
  if (!fiche) return non('inconnue', 'Tablette introuvable dans le stock.');
  if (fiche.commande !== (commande && commande.id)) return non('sans-commande', 'Sa fiche du stock n\'est pas reliée à cette commande : refaites l\'étape « Choisir la tablette ».');
  // D'abord ce que disent les fiches (relecture Fable 07/12) : une tablette revenue d'une autre famille et pas remise à
  // zéro n'affiche plus de code ; on doit lire « remettez-la à zéro », pas « allumez-la ».
  const d = decisionJumelage({ fiche, commande: commande ? { ...commande, expedition: 'envoyee' } : null, famille });
  const raisons = {
    bloquee: `Elle est notée « ${fiche.etat} » dans le stock : elle n'entrerait dans aucune famille.`,
    'sans-famille': 'Cette commande n\'a pas d\'espace famille : la tablette ne saurait pas où aller. Appelez le client.',
    'pas-preparee': 'L\'espace famille de cette commande n\'a pas été préparé à la commande : la tablette ne pourrait pas y entrer seule.',
    'autre-famille': 'Sa fiche du stock la dit dans une autre famille : remettez-la à zéro avant de l\'envoyer.',
  };
  if (d.etat !== 'jumeler' || d.fid !== commande.fid) return non(d.etat, raisons[d.etat] || `Elle ne trouverait pas sa famille (${d.etat}).`);
  if (!code) return non('silence', 'La tablette ne répond pas. Allumez-la, vérifiez qu\'elle a internet, puis touchez « Relier à la famille ».');
  if (!trouvee) return non('pas-prouvee', 'La tablette répond, mais le serveur ne la reconnaît pas : sa clé d\'installation n\'est pas reliée à sa fiche. Réinstallez-la sur le PC (Stocks et envois, « J\'installe une tablette »).');
  if (trouvee !== ficheId) return non('autre-tablette', 'La tablette allumée devant vous n\'est pas celle choisie pour cette commande. Prenez la bonne tablette, ou changez-la à l\'étape « Choisir la tablette ».');
  return { ok: true, etat: 'ok', message: null };
}

// Accès à la base pour verdictAvantColis (gestionStock, action avantColis). → verdict + nom de la famille si ok.
async function avantColis(db, { stock, commande, maintenant = Date.now() }, logger) {
  const ficheSnap = stock ? await db.doc(`stock/${stock}`).get() : null;
  const fiche = ficheSnap && ficheSnap.exists ? ficheSnap.data() : null;
  const cSnap = commande ? await db.doc(`commandes/${commande}`).get() : null;
  const c = cSnap && cSnap.exists ? { id: cSnap.id, ...cSnap.data() } : null;
  const fSnap = c && c.fid ? await db.doc(`families/${c.fid}`).get() : null;
  const famille = fSnap && fSnap.exists ? fSnap.data() : null;
  let code = null;
  let trouvee = null;
  if (fiche) {
    const trouves = new Map();
    for (const [champ, valeur] of [['tabletUid', fiche.tabletUid], ['serie', fiche.serieAndroid]]) {
      if (!valeur) continue;
      (await db.collection('pairings').where(champ, '==', valeur).get()).docs
        .forEach((d) => trouves.set(d.id, { id: d.id, data: d.data() }));
    }
    code = codeAuDepart([...trouves.values()], maintenant);
    if (code) {
      const f = await ficheDeLaTablette(db, code.data, logger);
      trouvee = f ? f.id : null;
    }
  }
  const v = verdictAvantColis({ code, trouvee, ficheId: stock, fiche, commande: c, famille });
  return v.ok ? { ...v, famille: famille && !famille.nomAChoisir ? famille.name || null : null, client: (c && c.nom) || null, code: code.id } : v;
}

// « Relier à la famille » (Préparer l'envoi, Tanguy 23/12 ; avant : « Vérifier », avantColis, qui ne faisait que dire
// oui) : la tablette entre dans sa famille pendant la préparation, avec le statut « chez Papote » (chez-papote.js).
// Rejoué : une tablette déjà entrée répond pareil. attendre : le temps laissé à la tablette pour écrire sa fiche.
// → { ok: true, famille, client, prete } (prete : elle est vraiment dedans, on peut l'éteindre) ou { ok: false, etat, message }.
// Première version de la tablette qui connaît « chez Papote » (la publiée d'avant : 254, 2.99.147). Plus ancienne, reliée
// ici, elle afficherait les photos sur l'établi et la famille lirait « Mamie a vu » (relecture du 24/12).
const VERSION_CHEZ_PAPOTE = 255;
async function relier(db, { stock, commande, attendre = 20000, pause = 1000 }, logger) {
  const dejaLa = async () => {
    const c = commande ? (await db.doc(`commandes/${commande}`).get()).data() : null;
    const fam = c && c.fid ? (await db.doc(`families/${c.fid}`).get()).data() : null;
    const e = Object.entries((fam && fam.chezPapote) || {}).find(([, x]) => x.stock === stock && x.commande === commande);
    return e ? { fid: c.fid, cle: e[0], fam, c } : null;
  };
  let la = await dejaLa();
  if (!la) {
    const v = await avantColis(db, { stock, commande }, logger);
    if (!v.ok) return v;
    // Écrite par la tablette avec son code (Sync.newPairing) ; absente : version d'avant.
    if (!(((await db.doc(`pairings/${v.code}`).get()).data() || {}).version >= VERSION_CHEZ_PAPOTE)) {
      return { ok: false, etat: 'ancienne-version', message: 'Mettez d\'abord la tablette à jour. Attendez son nouveau code (15 min au plus), puis recommencez.' };
    }
    const fait = await db.runTransaction(async (tx) => {
      const cRef = db.doc(`commandes/${commande}`);
      const pRef = db.doc(`pairings/${v.code}`);
      const [c, p] = await Promise.all([tx.get(cRef), tx.get(pRef)]);
      const famRef = db.doc(`families/${c.get('fid')}`);
      const fam = await tx.get(famRef);
      if (c.get('expedition') !== 'a-preparer') return { ok: false, etat: 'pas-a-preparer', message: 'Cette commande n\'est plus à préparer : rechargez la page.' };
      if (!fam.exists || !p.exists || p.get('status') !== 'waiting') return { ok: false, etat: 'silence', message: 'La tablette vient de changer de code. Attendez quelques secondes, puis recommencez.' };
      tx.update(pRef, {
        status: 'confirmed', fid: c.get('fid'), auto: true, chezPapote: true,
        familyName: fam.get('nomAChoisir') ? '' : (fam.get('name') || ''), claimedName: '',
        reservedAt: FieldValue.serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + ENTREE_TABLETTE_MS),
      });
      chezPapote.poser(tx, famRef, fam.data(), v.code, {
        motif: 'preparation', stock, commande, uids: [p.get('tabletUid') || null, p.get('callsUid') || null],
      });
      tx.update(cRef, { tabletteEntreeLe: FieldValue.serverTimestamp() });
      return { ok: true };
    });
    if (!fait.ok) return fait;
    if (logger) logger.info(`Commande ${commande} : tablette ${stock} reliée à sa famille, chez Papote.`);
    la = await dejaLa();
  }
  if (!la) return { ok: false, etat: 'sortie', message: 'La tablette n\'est plus dans la famille : recommencez.' };
  // « Vous pouvez éteindre la tablette » seulement quand elle est vraiment entrée (sa fiche est écrite).
  let prete = false;
  for (const fin = Date.now() + attendre; ;) {
    prete = !(await db.collection(`families/${la.fid}/members`).where('pairing', '==', la.cle).get()).empty;
    if (prete || Date.now() >= fin) break;
    await new Promise((r) => { setTimeout(r, pause); });
  }
  return { ok: true, etat: 'ok', prete, famille: la.fam.nomAChoisir ? null : la.fam.name || null, client: la.c.nom || null };
}

// La fiche stock de la tablette qui a écrit ce jumelage : par son compte, ou par son n° de série prouvé.
// Le n° de série est écrit par la tablette elle-même dans pairings/ : n'importe quel compte pourrait y mettre
// celui d'une tablette livrée et récupérer la famille. On ne le croit que si la clé App Check posée à
// l'installation de CE n° de série est reliée au même compte (appcheck.js, jetonAppCheck).
async function ficheDeLaTablette(db, p, logger) {
  const par = async (champ, valeur) => (valeur
    ? (await db.collection('stock').where(champ, '==', valeur).limit(1).get()).docs[0] || null : null);
  const connue = await par('tabletUid', p.tabletUid);
  if (connue || !p.serie) return connue;
  if (!(await serieProuvee(db, p.serie, p.tabletUid))) {
    if (logger) logger.warn(`Jumelage : n° de série ${p.serie} non prouvé pour le compte ${p.tabletUid || '?'}, ignoré.`);
    return null;
  }
  return par('serieAndroid', p.serie);
}

async function serieProuvee(db, serie, tabletUid) {
  if (!tabletUid) return false;
  const cles = await db.collection('clesTablettes').where('serie', '==', serie).get();
  return cles.docs.some((d) => d.get('tabletUid') === tabletUid);
}

// deps : { db, logger, villeAvecCoordonnees?, reveiller? }
// reveiller(code, jumelage) : réveil envoyé à la tablette (jumelage-push.js) ; absent, une tablette endormie attend un geste.
// prevenirPapote(titre, commandeId, detail) : e-mail à Papote (index.js) ; absent, la tablette sans famille n'alerte pas.
function brancher({ db, logger, villeAvecCoordonnees = installation.villeAvecCoordonnees, prevenirPapote = null, reveiller = null }) {
  // Famille créée au paiement, dans la même transaction que la commande qui la reçoit : un message Stripe
  // reçu deux fois ne crée jamais deux familles. Renvoie le fid (le même au deuxième passage), ou null.
  async function creer(commandeRef, meta = {}) {
    const avant = (await commandeRef.get()).data();
    if (!prepareePour(avant, meta)) return (avant && avant.fid) || null;
    const ville = await villeAvecCoordonnees(installation.villeDuRelais(avant), avant.livraison && avant.livraison.cp);
    return db.runTransaction(async (tx) => {
      const snap = await tx.get(commandeRef);
      const c = snap.data();
      if (!prepareePour(c, meta)) return (c && c.fid) || null;
      let invite = installation.codeAuHasard();
      for (let i = 0; i < 5 && (await tx.get(db.doc(`invites/${invite}`))).exists; i++) invite = installation.codeAuHasard();
      const famille = db.collection('families').doc();
      const email = c.email ? String(c.email).toLowerCase() : null;
      // Nom du proche donné à la commande (site, 09/12) : la famille le porte tout de suite. Sinon le nom d'attente,
      // et l'appli demande « Comment appelez-vous la personne ? ».
      const nomDonne = require('./nom-famille').nomALaCommande(c.proche && c.proche.nom);
      tx.set(famille, {
        name: nomDonne || NOM_D_ATTENTE, ...(nomDonne ? {} : { nomAChoisir: true }), code: invite, createdBy: null, createdAt: FieldValue.serverTimestamp(),
        proprietaireEmail: email, options: installation.OPTIONS_PAR_DEFAUT, volumeSonnerie: 100,
        veille: installation.VEILLE_NOUVELLE_FAMILLE, volume: installation.VOLUME_NOUVELLE_FAMILLE,
        luminosite: installation.LUMINOSITE_PAR_DEFAUT, rev: 1,
        // Remplacé tout de suite par l'abonnement de la commande (appliquer, juste après).
        abonnement: { statut: 'installation', majLe: FieldValue.serverTimestamp() },
        ...(ville ? { meteoVille: ville } : {}),
        installation: { etape: 'fini', preparee: true, commande: commandeRef.id, debut: FieldValue.serverTimestamp() },
      });
      tx.set(db.doc(`invites/${invite}`), { fid: famille.id, createdBy: null });
      // Celui qui a payé entre directement (appli : « Mes invitations »), sans attendre qu'on l'accepte.
      if (email) {
        tx.set(famille.collection('invitations').doc(email), {
          email, fid: famille.id, familyName: nomDonne || NOM_D_ATTENTE, invitedBy: 'Papote', preparee: true,
          // Prénom proposé dans « Vos informations » (il reste modifiable) : celui du paiement (Tanguy, 09/12).
          ...(prenomDuNom(c.nom) ? { prenom: prenomDuNom(c.nom) } : {}),
          // Numéro tapé à la commande, proposé au même endroit (24/12) : à lui seul (cette invitation est à son adresse,
          // effacée quand il entre), et confirmé par le code SMS comme un numéro tapé. Fixe ou étranger : rien.
          ...(telNormalise(c.telephone) ? { telephone: telNormalise(c.telephone) } : {}),
          createdAt: FieldValue.serverTimestamp(),
        });
      }
      tx.update(commandeRef, { fid: famille.id, famillePreparee: true });
      return famille.id;
    });
  }

  // Nouveau code affiché par une tablette : jumelage confirmé par le serveur si elle part vers une famille préparée.
  async function jumeler(ref, p) {
    if (!p || p.status !== 'waiting') return { etat: 'ignore' };
    const fiche = await ficheDeLaTablette(db, p, logger);
    const t = fiche ? fiche.data() : null;
    const commande = t && t.commande ? (await db.doc(`commandes/${t.commande}`).get()).data() || null : null;
    const famille = commande && commande.fid ? (await db.doc(`families/${commande.fid}`).get()).data() || null : null;
    const d = decisionJumelage({ fiche: t, commande, famille });
    if (d.etat !== 'jumeler') {
      if (d.etat === 'bloquee') logger.warn(`Jumelage ${ref.id} : tablette ${t.ref || fiche.id} ${t.etat}, pas de famille.`);
      await signalerSansFamille(ref, p, { decision: d, fiche: t, commande })
        .catch((e) => logger.error(`Jumelage ${ref.id} : Papote non prévenu`, e.message));
      return d;
    }
    const fait = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists || snap.get('status') !== 'waiting') return false;
      // Tablette de remplacement (la commande a déjà eu la sienne) : elle s'allume d'abord chez Papote, elle entre donc
      // avec le statut « chez Papote » ; « Colis déposé » puis son allumage chez le client l'en sortent.
      const enPreparation = remplace(commande, fiche.id);
      if (enPreparation) {
        const famRef = db.doc(`families/${d.fid}`);
        const fam = await tx.get(famRef);
        if (!fam.exists) return false;
        // Remise à zéro pendant une réparation : sa ligne d'avant (ancien code) s'en va avec ses anciens comptes, que plus
        // aucune tablette ne porte. Avant (relecture du 24/12), deux lignes : « Colis déposé » datait la mauvaise.
        const anciennes = chezPapote.lignesDuStock(fam.data(), fiche.id).filter(([k]) => k !== ref.id);
        const reste = Object.fromEntries(Object.entries(fam.data().chezPapote || {}).filter(([k]) => !anciennes.some(([a]) => a === k)));
        const neufs = [p.tabletUid, p.callsUid];
        for (const uid of new Set(anciennes.flatMap(([, e]) => e.uids || []))) {
          if (uid && !neufs.includes(uid)) tx.delete(db.doc(`families/${d.fid}/members/${uid}`));
        }
        chezPapote.poser(tx, famRef, { ...fam.data(), chezPapote: reste }, ref.id, {
          // La même, réparée puis remise à zéro (recueLe : « Réparée, je renvoie la même ») : les derniers envois en grand.
          motif: commande.remplacement.recueLe ? 'reparation' : 'remplacement', stock: fiche.id, commande: t.commande, uids: [p.tabletUid || null, p.callsUid || null],
          ...(commande.remplacement.renvoyeeLe ? { renvoyeeLe: commande.remplacement.renvoyeeLe } : {}),
        });
      }
      tx.update(ref, {
        status: 'confirmed', fid: d.fid, auto: true, ...(enPreparation ? { chezPapote: true } : {}),
        // Nom d'attente : la tablette garde son nom « Tablette » plutôt que « Votre proche ».
        familyName: famille.nomAChoisir ? '' : (famille.name || ''), claimedName: '',
        reservedAt: FieldValue.serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + ENTREE_TABLETTE_MS),
      });
      // Plus de rappel « votre tablette vous attend » (rappelsJumelage) : elle est dans sa famille.
      if (!enPreparation) tx.update(db.doc(`commandes/${t.commande}`), { tabletteRelieeLe: FieldValue.serverTimestamp(), allumeeLe: commande.allumeeLe || Date.now() });
      return true;
    });
    if (fait) logger.info(`Jumelage ${ref.id} : tablette ${t.ref || fiche.id} entrée seule dans la famille ${d.fid}.`);
    return fait ? d : { etat: 'deja-pris' };
  }

  // Tablette remise en main propre (commande passée « envoyee », remise: 'main-propre') : si elle affiche déjà
  // un code, elle entre dans sa famille tout de suite, par le même jumeler qu'à la création d'un code. Sans risque de double entrée : jumeler ne
  // confirme qu'un code encore « waiting » (transaction), et un deuxième passage ne trouve plus rien à confirmer.
  // maintenant : heure du passage « envoyee » (heure du serveur). → [{ fiche, code, etat }].
  // seulement : une fiche du stock précise (tabletteARelier).
  // Écran éteint depuis plus d'une heure, elle n'écrit plus de code : réveillée, elle en écrit un neuf, et y entre par lui.
  async function jumelerCommande(commandeId, { maintenant = Date.now(), seulement = null } = {}) {
    const fiches = await db.collection('stock').where('commande', '==', commandeId).get();
    const faits = [];
    for (const fiche of fiches.docs) {
      if (seulement && fiche.id !== seulement) continue;
      const t = fiche.data();
      if (ETATS_BLOQUES.includes(t.etat)) continue;
      // Les codes de cette tablette : par son compte (déjà connu) ou par son n° de série (jumeler le vérifie).
      const trouves = new Map();
      for (const [champ, valeur] of [['tabletUid', t.tabletUid], ['serie', t.serieAndroid]]) {
        if (!valeur) continue;
        (await db.collection('pairings').where(champ, '==', valeur).get()).docs
          .forEach((d) => trouves.set(d.id, { id: d.id, ref: d.ref, data: d.data() }));
      }
      const code = codeAuDepart([...trouves.values()], maintenant);
      if (!code) {
        const vieux = dernierCode([...trouves.values()]);
        if (vieux && reveiller) await reveiller(vieux.id, vieux.data);
        continue;
      }
      const d = await jumeler(code.ref, code.data);
      faits.push({ fiche: fiche.id, code: code.id, etat: d.etat });
    }
    return faits;
  }

  // La fiche `stock` vient d'être reliée à `commandeId` : mêmes règles que le prochain code de la tablette, sans l'attendre.
  // Rien si ce code n'y entrerait pas (colis pas encore parti…). La commande a déjà eu une tablette et n'a pas encore noté
  // celle-ci comme remplaçante (gestion.js, remplacer, écrit la fiche d'abord) : la commande modifiée s'en charge juste
  // après ; sinon elle entrerait sans le statut « chez Papote ».
  async function tabletteARelier(commandeId, { stock = null, maintenant = Date.now() } = {}) {
    const c = (await db.doc(`commandes/${commandeId}`).get()).data();
    if (!c || !c.fid || c.expedition !== 'envoyee') return [];
    const cible = stock || (c.remplacement && c.remplacement.nouvelle) || null;
    if (c.tabletteRelieeLe && !(cible && remplace(c, cible))) return [];
    return jumelerCommande(commandeId, { maintenant, seulement: cible });
  }

  // Tablette sans famille (alerteSansFamille) : Papote prévenu une seule fois par tablette et par commande, même si
  // elle refait un code tous les quarts d'heure (alertesJumelage/{cle}, créé une fois, serveur seulement).
  async function signalerSansFamille(ref, p, contexte) {
    if (!prevenirPapote) return false;
    const premier = alerteSansFamille({ ...contexte, p });
    if (!premier) return false;
    const marque = db.doc(`alertesJumelage/${premier.cle}`);
    if ((await marque.get()).exists) return false;
    // En cours d'installation sur un PC (28/12, T-004) : elle affiche son code avant d'être notée dans le stock. Rien n'est
    // marqué : installation abandonnée depuis un jour et tablette toujours allumée, le code suivant prévient.
    if (contexte.decision.etat === 'inconnue' && await enInstallation(db, p.serie)) return false;
    // Tablette inconnue : son n° de série est-il au moins dans le stock (clé d'installation à refaire) ?
    const serieConnue = contexte.decision.etat === 'inconnue' && !!p.serie
      && !(await db.collection('stock').where('serieAndroid', '==', p.serie).limit(1).get()).empty;
    const a = alerteSansFamille({ ...contexte, p, serieConnue });
    try {
      await marque.create({
        serie: p.serie || null, tabletUid: p.tabletUid || null, code: ref.id, etat: contexte.decision.etat,
        commande: (contexte.fiche && contexte.fiche.commande) || null, le: FieldValue.serverTimestamp(),
      });
    } catch (e) {
      if (e.code === 6) return false; // ALREADY_EXISTS : un autre code de la même tablette est passé juste avant
      throw e;
    }
    logger.warn(`Jumelage ${ref.id} : ${a.titre}`);
    await prevenirPapote(a.titre, (contexte.fiche && contexte.fiche.commande) || null, a.detail);
    return true;
  }

  // Le premier proche qui entre dans une famille préparée sans responsable en devient le responsable :
  // celui qui a payé (invitation), ou celui à qui il a passé le code famille de l'e-mail (fiche « pending »,
  // acceptée d'office : il n'y a encore personne pour l'accepter). Renvoie true si ce membre est devenu responsable.
  async function proprietaire(fid, uid) {
    const famRef = db.doc(`families/${fid}`);
    const membreRef = famRef.collection('members').doc(uid);
    return db.runTransaction(async (tx) => {
      const [fam, membre] = await Promise.all([tx.get(famRef), tx.get(membreRef)]);
      if (!fam.exists || !membre.exists || fam.get('createdBy')) return false;
      if (!(fam.get('installation') || {}).preparee || membre.get('role') !== 'famille') return false;
      if (!estLePayeur(fam.data(), membre.data())) return false;
      tx.update(famRef, { createdBy: uid, rev: FieldValue.increment(1) });
      if (fam.get('code')) tx.set(db.doc(`invites/${fam.get('code')}`), { createdBy: uid }, { merge: true });
      if (membre.get('status') === 'pending') tx.update(membreRef, { status: 'active' });
      return true;
    });
  }

  // « Comment appelez-vous la personne ? » : le responsable donne le nom de la famille préparée.
  // La fiche de la tablette (déjà entrée sous le nom « Tablette ») prend aussi ce nom, comme à l'installation.
  async function nommer(fid, uid, saisie) {
    const nom = typeof saisie === 'string' ? saisie.replace(/\s+/g, ' ').trim() : '';
    if (!nom || nom.length > 40) throw new HttpsError('invalid-argument', 'Indiquez comment vous appelez la personne (40 caractères au plus).');
    const famRef = db.doc(`families/${fid}`);
    const fam = (await famRef.get()).data();
    if (!fam) throw new HttpsError('not-found', 'Famille introuvable.');
    if (fam.createdBy !== uid && !(fam.admins || []).includes(uid)) {
      throw new HttpsError('permission-denied', 'Réservé aux responsables de la famille.');
    }
    const tablettes = await famRef.collection('members').where('role', '==', 'tablette').get();
    const lot = db.batch();
    lot.update(famRef, { name: nom, nomAChoisir: FieldValue.delete(), rev: FieldValue.increment(1) });
    tablettes.docs.forEach((d) => lot.update(d.ref, { name: nom }));
    await lot.commit();
    return { ok: true };
  }

  // Fiche de la tablette écrite après le nom : jumelée quand la famille portait encore le nom d'attente, elle
  // s'appelle « Tablette » (Sync.java) alors que nommer() est déjà passé. Elle prend le nom de la famille.
  async function nomDeLaTablette(fid, uid) {
    const famRef = db.doc(`families/${fid}`);
    const membreRef = famRef.collection('members').doc(uid);
    return db.runTransaction(async (tx) => {
      const [fam, membre] = await Promise.all([tx.get(famRef), tx.get(membreRef)]);
      if (!fam.exists || !membre.exists || membre.get('role') !== 'tablette') return false;
      if (!(fam.get('installation') || {}).preparee || fam.get('nomAChoisir') || !fam.get('name')) return false;
      if (membre.get('name') === fam.get('name')) return false;
      tx.update(membreRef, { name: fam.get('name') });
      return true;
    });
  }

  return { creer, jumeler, jumelerCommande, tabletteARelier, proprietaire, nommer, nomDeLaTablette };
}

module.exports = {
  brancher, ficheDeLaTablette, serieProuvee, avantColis, relier,
  regles: { estLePayeur, prenomDuNom, verdictAvantColis, prepareePour, tabletteDansLaFamille, remplace, decisionJumelage, alerteSansFamille, ficheRelie, commandeRelie, codeAuDepart, CODE_FRAIS_MS, ETATS_BLOQUES, NOM_D_ATTENTE },
};
