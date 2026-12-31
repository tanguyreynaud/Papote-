// Fiche du compte pour le chat de support (supportChat, support.js) : lecture seule, jamais d'action.
//
// Chantier 2 du chat (validé par Tanguy le 18/11) : le chat voit l'état du compte de la personne qui écrit.
//
//   Dans l'appli famille, la bulle (vitrine/chat-support.js) envoie le jeton de connexion (Authorization: Bearer …)
//   et la famille ouverte ({ famille: fid }). quiEcrit vérifie le jeton et que la personne est bien membre active de
//   CETTE famille (pas la tablette) : sinon le chat répond comme avant, sans fiche.
//   lireFamille lit, champ par champ (select / fieldMask, comme ia-admin.js), l'état de la tablette, l'abonnement,
//   la carte SIM, la commande et le colis, les réglages ; resumeFamille en fait quelques lignes pour l'IA.
//   Jamais de téléphone, d'adresse, d'e-mail, de nom d'un autre membre, d'IBAN ni de photo : ces champs ne sont
//   même pas lus. Les détails de paiement (impayé, prochain prélèvement, arrêt prévu) ne sont donnés qu'aux
//   responsables (propriétaire et responsables nommés), qui seuls peuvent agir sur l'abonnement.
//
//   Sur le site (personne non connectée) : suivi de commande avec le code de commande ET l'e-mail de la commande,
//   écrits dans la conversation (jamais un seul des deux). trouverCodeEmail les cherche dans les derniers messages
//   de la personne ; lireCommande ne répond que si les deux correspondent à la même commande.
//
// Rien n'est écrit en base ici. Le chat ne fait aucune action, surtout pas sur l'argent : il lit, explique, et dit
// quel bouton de l'appli toucher (c'est la personne qui appuie).

const ABONNEMENTS = {
  actif: 'actif',
  impaye: 'paiement en retard',
  suspendu: 'en pause pour impayé (la tablette est en pause)',
  resilie: 'résilié (terminé)',
  aucun: 'aucun abonnement en cours',
  offert: 'offert (rien à payer)',
  installation: 'en cours d’installation (pas encore commencé)',
};
const ROLES = { proprietaire: 'propriétaire du compte (a créé la famille)', responsable: 'responsable de la famille', membre: 'proche (membre de la famille, pas responsable)' };
const { prochainRenouvellement, moForfait, bellesImages, minutesVisio, dureeTexte, goTexte } = require('./forfait-sim');

const ALPHABET_CODE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const MESSAGES_FOUILLES = 6; // derniers messages de la personne où chercher le code de commande et l'e-mail

function enMillis(v) {
  if (v == null) return null;
  if (typeof v.toMillis === 'function') return v.toMillis();
  if (v instanceof Date) return v.getTime();
  if (typeof v === 'string') { const t = Date.parse(v); return Number.isFinite(t) ? t : null; }
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function ilYA(ms, maintenant) {
  const min = Math.max(0, Math.round((maintenant - ms) / 60000));
  if (min < 2) return 'à l’instant';
  if (min < 60) return `il y a ${min} min`;
  // « 6 heures » et non « 6 h » : « hors ligne depuis 6 h » se lisait « depuis 6 h du matin » (banc IA, 21/12).
  if (min < 48 * 60) { const h = Math.round(min / 60); return `il y a ${h} heure${h > 1 ? 's' : ''}`; }
  return `il y a ${Math.round(min / 1440)} jours`;
}

const date = (ms) => new Date(ms).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' }).replace(/(^| )1 /, '$11er ');
// Texte court sans retour à la ligne ni crochet : un nom de famille ne peut pas glisser une consigne ou une balise.
const court = (v, max = 40) => String(v == null ? '' : v).replace(/[\r\n[\]<>{}]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const idSur = (v) => (typeof v === 'string' && /^[\w.-]{1,128}$/.test(v) ? v : null);

// ---------- Qui écrit (appli) ----------

// null (chat sans fiche) ou { uid, fid, role, famille }. verifier = admin.auth().verifyIdToken.
// Jamais d'exception : un jeton absent, expiré ou faux, une famille inconnue, un membre en attente ou la tablette
// elle-même donnent null.
async function quiEcrit(req, { db, verifier }) {
  try {
    const entete = String((req.headers && (req.headers.authorization || req.headers.Authorization)) || '');
    const m = entete.match(/^Bearer\s+([\w.-]{20,4096})$/);
    const fid = idSur(req.body && req.body.famille);
    if (!m || !fid) return null;
    const jeton = await verifier(m[1]);
    const uid = jeton && idSur(jeton.uid);
    if (!uid) return null;
    const base = db();
    const [famille, membre] = await Promise.all([
      base.doc(`families/${fid}`).get(),
      base.doc(`families/${fid}/members/${uid}`).get(),
    ]);
    if (!famille.exists || !membre.exists) return null;
    if ((membre.get('status') || 'active') === 'pending' || membre.get('role') === 'tablette') return null;
    const createdBy = famille.get('createdBy');
    const admins = famille.get('admins') || [];
    const role = createdBy === uid ? 'proprietaire' : (Array.isArray(admins) && admins.includes(uid) ? 'responsable' : 'membre');
    // Prénom (« Vos informations ») : sert à signer la remarque préremplie du chat (Tanguy, 23/12).
    const prenom = String(membre.get('name') || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    return { uid, fid, role, famille, prenom };
  } catch (e) {
    return null;
  }
}

// ---------- Lecture (appli) ----------

// Lecture seule, seulement les champs utiles. famille : l'instantané déjà lu par quiEcrit.
async function lireFamille(db, { fid, famille }) {
  const base = db();
  const f = (p) => famille.get(p);
  const abonnement = {
    statut: f('abonnement.statut'), graceJusqua: f('abonnement.graceJusqua'), finPeriode: f('abonnement.finPeriode'),
    essaiJusqua: f('abonnement.essaiJusqua'), resiliationLe: f('abonnement.resiliationLe'), formule: f('abonnement.formule'),
    gratuit: f('abonnement.gratuit') === true,
    commande: idSur(f('abonnement.stripeSubscriptionId')),
  };
  const [membres, stock] = await Promise.all([
    base.collection(`families/${fid}/members`)
      .select('role', 'status', 'pairing', 'lastOnline', 'lastSeen', 'lastActive', 'battery.level', 'battery.charging', 'battery.unpluggedAt',
        'wifi.ssid', 'sim.reseau', 'sim.signal', 'sim.dataMoisMo', 'sim.dataCycleMo', 'appVersion').get(),
    base.collection('stock').where('fid', '==', fid).select('ref', 'etat', 'simId', 'commande').get(),
  ]);
  const { chezLaFamille } = require('./chez-papote');
  const enPapote = f('chezPapote') || null;
  const chezElle = new Set(chezLaFamille({ chezPapote: enPapote }, membres.docs).map((d) => d.id));
  const tous = membres.docs.filter((d) => chezElle.has(d.id)).map((d) => ({ id: d.id, ...lireChamps(d, ['role', 'status', 'lastOnline', 'lastSeen', 'lastActive', 'battery', 'wifi', 'sim', 'appVersion']) }));
  const tablettes = tous.filter((m) => m.role === 'tablette');
  const fiches = stock.docs.map((d) => ({ id: d.id, ref: d.get('ref'), etat: d.get('etat'), simId: idSur(d.get('simId')), commande: idSur(d.get('commande')) }));
  const simId = (fiches.find((t) => t.etat === 'chez-client' && t.simId) || fiches.find((t) => t.simId) || {}).simId;
  const [sim, commande] = await Promise.all([
    simId ? base.doc(`sims/${simId}`).get().then((s) => (s.exists ? { statut: s.get('statut'), go: s.get('go'), prochaineRecharge: s.get('prochaineRecharge'), periode: s.get('periode'),
      jourRenouvellement: s.get('jourRenouvellement'), activation: s.get('activation'), derniereRecharge: s.get('derniereRecharge'), renouvellementAuto: s.get('renouvellementAuto') } : null)) : null,
    abonnement.commande ? lireDocCommande(base, abonnement.commande) : commandeSansStripe(base, fid, f('installation.commande')),
  ]);
  return {
    nom: f('name'),
    nomAChoisir: f('nomAChoisir') === true,
    veille: f('veille'),
    abonnement,
    tablettes,
    proches: tous.filter((m) => m.role !== 'tablette' && (m.status || 'active') !== 'pending').length,
    enAttente: tous.filter((m) => m.role !== 'tablette' && m.status === 'pending').length,
    stock: fiches,
    sim,
    commande,
  };
}

function lireChamps(snap, champs) {
  const r = {};
  for (const c of champs) { const v = snap.get(c); if (v !== undefined) r[c] = v; }
  return r;
}

const CHAMPS_COMMANDE = ['code', 'formule', 'expedition', 'envoyeeLe', 'suivi', 'livraison.cp', 'remise', 'preparation.recuLe',
  'restitution.statut', 'restitution.avant', 'restitution.etiquetteLe', 'pause', 'hospitalisations', 'creeLe', 'motif', 'remplacement.statut',
  'allumeeLe', 'tabletteEntreeLe'];

async function lireDocCommande(base, id) {
  const [s] = await base.getAll(base.doc(`commandes/${id}`), { fieldMask: CHAMPS_COMMANDE });
  if (!s || !s.exists) return null;
  return {
    code: s.get('code'), formule: s.get('formule'), expedition: s.get('expedition'), envoyeeLe: s.get('envoyeeLe'), suivi: s.get('suivi'), cp: s.get('livraison.cp'),
    remise: s.get('remise'), recuLe: s.get('preparation.recuLe'), restitution: s.get('restitution.statut') ? { statut: s.get('restitution.statut'), avant: s.get('restitution.avant'), qr: !!s.get('restitution.etiquetteLe') } : null,
    pauseJusqua: s.get('pause.jusqua'), pause: s.get('pause') || null, hospitalisations: s.get('hospitalisations') || [], creeLe: s.get('creeLe'),
    // Départ des 30 jours : premier allumage, au plus tard 7 jours après le retrait (abonnement.js, 23/12).
    reception: require('./abonnement').receptionDe({ allumeeLe: s.get('allumeeLe'), tabletteEntreeLe: s.get('tabletteEntreeLe'), preparation: { recuLe: s.get('preparation.recuLe') } }),
    deces: s.get('motif') === 'deces', remplacement: s.get('remplacement.statut') || null,
  };
}

// Famille sans abonnement Stripe (5e passe « états de transition », 10/12) : commande offerte (les mamies, dont la
// famille de Mamie), ou famille préparée avant le premier prélèvement. Le chat ne lisait la commande que par
// l'abonnement Stripe : pour elles, il ne savait rien du colis, d'un deuil, d'une panne, d'un retour ni d'une pause
// hospitalisation, et pouvait proposer de dépanner une tablette rangée dans son carton. On prend la commande notée à
// l'installation, sinon la plus récente de la famille qui n'est pas annulée.
async function commandeSansStripe(base, fid, installee) {
  const id = idSur(installee);
  if (id) return lireDocCommande(base, id);
  const snap = await base.collection('commandes').where('fid', '==', fid).select('creeLe', 'expedition').limit(10).get();
  const vivantes = snap.docs.filter((d) => d.get('expedition') !== 'annulee')
    .sort((a, b) => (enMillis(b.get('creeLe')) || 0) - (enMillis(a.get('creeLe')) || 0));
  return vivantes.length ? lireDocCommande(base, vivantes[0].id) : null;
}

// ---------- Résumé pour l'IA ----------

function lienSuivi(suivi, cp) {
  const p = new URLSearchParams({ numeroExpedition: suivi });
  if (cp) p.set('codePostal', cp);
  return `https://www.mondialrelay.fr/suivi-de-colis/?${p}`;
}

// L'offre de la famille (« wifi » = sur la box, abonnement.js) : le guide parle surtout de l'offre avec carte SIM, et le
// chat ne savait pas laquelle il avait en face (carte SIM, SMS du SOS et numéro annoncés à une famille qui n'en a pas).
const surLaBox = (d) => ((d.abonnement && d.abonnement.formule) || (d.commande && d.commande.formule)) === require('./abonnement').FORMULE_BOX;
const LIGNE_BOX = 'Offre : sur la box du proche, 19,90 € par mois, SANS carte SIM. Donc pas de numéro de téléphone pour la tablette, pas de limite de 1 Go ; « Appeler » et le bouton SOS passent par l’appli des proches (notifications acceptées), sans SMS ni appel téléphonique, et seulement si la box marche. Tablette hors ligne : vérifier la box et son Wi-Fi, jamais une carte SIM.';
const LIGNE_SIM = 'Offre : avec carte SIM, 29,90 € par mois.';

// Étape de la commande et du colis, en clair. c : commande lue par lireDocCommande.
function lignesCommande(c, maintenant) {
  if (!c) return [];
  const l = [];
  const recu = enMillis(c.recuLe);
  const envoyee = enMillis(c.envoyeeLe);
  if (c.expedition === 'annulee') l.push('Commande : annulée.');
  else if (c.expedition === 'paiement-en-attente') l.push('Commande : enregistrée, la banque n’a pas encore confirmé le premier prélèvement sur son compte bancaire (quelques jours) ; la tablette part ensuite.');
  else if (c.expedition === 'a-preparer') l.push('Commande : payée, tablette en préparation, pas encore envoyée.');
  else if (recu) {
    // Banc IA (21/12) : le chat ne faisait pas le lien entre la date de réception et les 30 jours pour changer d'avis
    // (« Résilier » au lieu de « Annuler ma commande », 60 € annoncés perdus).
    const fin30 = (enMillis(c.reception) || recu) + 30 * 864e5;
    const delai = fin30 > maintenant && !c.restitution && !c.deces
      ? ` Encore dans les 30 jours pour changer d’avis (jusqu’au ${date(fin30)}) : pour arrêter, c’est « Annuler ma commande » (même endroit que « Résilier l’abonnement ») ; une fois la tablette rendue, tout ce qui a été payé est remboursé, 60 € compris, et aucun mois d’abonnement n’est dû.`
      : '';
    l.push(`Commande : tablette ${c.remise === 'main-propre' ? 'remise en main propre' : 'reçue (colis retiré)'} le ${date(recu)}.${delai}`);
  }
  else if (envoyee || c.expedition === 'envoyee') {
    const suivi = typeof c.suivi === 'string' && /^[A-Z0-9]{6,30}$/.test(c.suivi) ? c.suivi : null;
    l.push(`Commande : colis envoyé${envoyee ? ` le ${date(envoyee)}` : ''} en point relais Mondial Relay, pas encore noté comme retiré.${suivi ? ` Lien de suivi du colis : ${lienSuivi(suivi, typeof c.cp === 'string' ? c.cp.slice(0, 10) : '')}` : ''}`);
  }
  // 2e passe « états de transition » (09/12) : le chat ne savait rien d'un deuil ni d'un remplacement en cours, et
  // pouvait proposer d'envoyer une photo ou de dépanner une tablette déjà déclarée en panne.
  if (c.deces) l.push('Arrêt demandé après le décès du proche : réponds avec beaucoup de délicatesse, sans jamais proposer d’envoyer des photos, d’appeler la tablette ni de reprendre l’abonnement. Rien ne presse pour le retour de la tablette.');
  if (c.remplacement === 'attente-retour') l.push('Tablette déclarée en panne : Papote attend son retour (bon de retour reçu par e-mail, retour offert) et envoie la nouvelle dès son arrivée. Inutile de la dépanner.');
  else if (c.remplacement === 'reparation') l.push('Tablette en panne reçue chez Papote, en réparation : la même revient, et retrouve la famille toute seule quand on la branche. Inutile de la dépanner.');
  else if (c.remplacement === 'fait' && c.sansTablette) l.push('Tablette de remplacement en route : à son arrivée, il suffit de la brancher, elle retrouve la famille toute seule.');
  const pause = enMillis(c.pauseJusqua);
  // 5e passe (10/12) : une tablette éteinte pendant une pause ou dans son carton de retour n'est pas en panne.
  if (pause && pause > maintenant) l.push(`Pause hospitalisation en cours jusqu’au ${date(pause)} : la tablette peut rester éteinte, c’est normal ; ne propose pas de la dépanner.`);
  if (c.restitution) {
    const avant = enMillis(c.restitution.avant);
    // Les vrais états écrits par le serveur (index.js, gestion.js) : « en-route » et « recue » n'ont jamais existé, et
    // « rendue », « a-recuperer » ou « annulee » arrivaient tels quels dans la fiche (passe du 09/12).
    const etats = { attendue: 'tablette à renvoyer', 'a-recuperer': 'tablette à rendre à Papote', rendue: 'tablette renvoyée et bien reçue par Papote', facturee: 'tablette jamais rendue, matériel facturé', echec: 'tablette jamais rendue, prélèvement du matériel refusé' };
    const etat = etats[c.restitution.statut];
    // Abonnement repris (« annulee ») ou état inconnu : rien à dire sur un retour.
    if (etat) {
      const qr = c.restitution.statut === 'attendue' && c.restitution.qr ? ', QR code de retour déjà créé (il est aussi dans l’e-mail reçu)' : '';
      l.push(`Retour de la tablette : ${etat}${avant && c.restitution.statut === 'attendue' ? `, au plus tard le ${date(avant)}` : ''}${qr}${c.restitution.statut === 'attendue' ? ' (appli : Réglages, « Mon profil », « Abonnement », « Je renvoie la tablette ») ; hors ligne, elle est sans doute déjà rangée : ne propose pas de la dépanner' : ''}.`);
    }
  }
  return l;
}

// Une ligne par tablette : en ligne ou non, Wi-Fi ou carte SIM, batterie, vue ou touchée, version.
function ligneTablette(t, maintenant, veille) {
  const m = [];
  const vu = enMillis(t.lastOnline);
  if (!vu) m.push('jamais connectée pour l’instant');
  else if (maintenant - vu <= require('./alertes').silenceTolere(veille, maintenant)) m.push(`en ligne (dernier signe de vie ${ilYA(vu, maintenant)})`);
  else m.push(`hors ligne depuis ${ilYA(vu, maintenant).replace('il y a ', '')} (dernier signe de vie le ${date(vu)} à ${new Date(vu).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).replace(':', ' h ')})`);
  if (t.wifi && t.wifi.ssid) m.push('sur le Wi-Fi');
  else if (t.sim && t.sim.reseau) m.push(`sur la carte SIM (${court(t.sim.reseau, 8)}${Number.isFinite(t.sim.signal) && t.sim.signal >= 0 ? `, signal ${t.sim.signal} sur 4` : ''})`);
  const b = t.battery || {};
  if (Number.isFinite(b.level)) {
    const debranchee = enMillis(b.unpluggedAt);
    m.push(`batterie ${Math.round(b.level)} %, ${b.charging ? 'branchée' : `débranchée${debranchee ? ` depuis ${ilYA(debranchee, maintenant).replace('il y a ', '')}` : ''}`}`);
  }
  const regardee = enMillis(t.lastSeen);
  const touchee = enMillis(t.lastActive);
  if (regardee) m.push(`quelqu’un vu devant l’écran ${ilYA(regardee, maintenant)}`);
  if (touchee) m.push(`écran touché ${ilYA(touchee, maintenant)}`);
  if (typeof t.appVersion === 'string' && /^[\w.-]{1,20}$/.test(t.appVersion)) m.push(`version ${t.appVersion}`);
  return `Tablette : ${m.join(' ; ')}.`;
}

// Prochain prélèvement vraiment pris : un mois offert pour hospitalisation (abonnement.js, plus de 2 semaines) est annoncé
// comme tel, au lieu de « prochain prélèvement le … » pour une date où rien n'est pris.
function prochainPrelevement(c, fin) {
  const regles = require('./abonnement');
  const dates = c ? regles.prelevementsHospitalisation(c, fin) : [];
  const liste = dates.length ? dates : [{ le: fin, offert: Boolean(c) && regles.moisOffertHospitalisation(c, fin) }];
  const offerts = liste.filter((x) => x.offert).map((x) => date(x.le));
  const suivant = liste.find((x) => !x.offert);
  return (offerts.length ? `, rien n’est prélevé le ${offerts.join(' ni le ')} (mois avec plus de 2 semaines à l’hôpital)` : '')
    + (suivant ? `, prochain prélèvement le ${date(suivant.le)}` : '');
}

// Fiche pour l'IA, en quelques lignes. d : lireFamille ; qui : quiEcrit.
function resumeFamille(d, qui, maintenant) {
  const l = [];
  const responsable = qui.role !== 'membre';
  l.push(`Personne qui écrit : ${ROLES[qui.role]}.`);
  if (d.nom && !d.nomAChoisir) l.push(`Nom donné à la tablette : « ${court(d.nom)} ».`);
  // Une tablette a deux comptes (affichage et appels, Sync.java) : seul celui qui donne des nouvelles compte. On garde
  // celui vu en ligne le plus récemment, comme l'appli (famille.js, targetTablet).
  const tablette = d.tablettes.slice().sort((x, y) => (enMillis(y.lastOnline) || 0) - (enMillis(x.lastOnline) || 0))[0];
  l.push(tablette ? ligneTablette(tablette, maintenant, d.veille) : 'Tablette : pas encore reliée à la famille.');

  const abo = d.abonnement || {};
  if (abo.statut) {
    let a = `Abonnement : ${ABONNEMENTS[abo.statut] || court(abo.statut, 20)}`;
    if (responsable) {
      const grace = enMillis(abo.graceJusqua);
      if (abo.statut === 'impaye' && grace) a += `, la tablette se mettra en pause le ${date(grace)} si rien n’est réglé`;
      const arret = enMillis(abo.resiliationLe);
      if (arret && ['actif', 'impaye'].includes(abo.statut)) a += `, arrêt demandé : l’abonnement s’arrête le ${date(arret)}`;
      const fin = enMillis(abo.finPeriode);
      const essai = enMillis(abo.essaiJusqua);
      if (abo.gratuit) a += ', gratuit grâce à son code promo : aucun mois n’est prélevé, ni le dernier mois à l’arrêt, ni le matériel (ne jamais lui annoncer de prélèvement)';
      else if (abo.statut === 'actif' && !arret && essai && essai > maintenant) {
        // Hospitalisation dès le premier mois : lui non plus n'est pas prélevé.
        const suite = prochainPrelevement(d.commande, essai);
        a += suite.startsWith(', prochain') ? `, premier prélèvement le ${date(essai)}` : suite;
      }
      if (!abo.gratuit && abo.statut === 'actif' && !arret && !(essai && essai > maintenant) && fin && fin > maintenant) a += prochainPrelevement(d.commande, fin);
    }
    l.push(`${a}.`);
    if (!responsable && ['impaye', 'suspendu', 'resilie'].includes(abo.statut)) {
      l.push('Les détails du paiement ne sont visibles que d’un responsable de la famille : c’est lui qui règle, depuis son téléphone.');
    }
  }

  if (surLaBox(d)) l.push(LIGNE_BOX);
  else if (abo.formule || (d.commande && d.commande.formule)) l.push(LIGNE_SIM);

  const sim = d.sim;
  if (!sim && d.abonnement && d.abonnement.formule === 'wifi') {
    l.push('Tablette branchée sur la box de la maison, sans carte SIM : pas de forfait internet ni de limite d’appels vidéo ; sans la box, elle n’a pas internet.');
  }
  if (sim) {
    const s = [];
    if (sim.statut) s.push(sim.statut === 'active' ? 'active' : sim.statut === 'suspendue' ? 'suspendue' : court(sim.statut, 20));
    // Un seul compteur : celui de la tablette depuis le dernier renouvellement du forfait (sinon depuis le 1er du mois).
    const lu = (x) => (Number.isFinite(x.sim.dataCycleMo) && x.sim.dataCycleMo >= 0 ? x.sim.dataCycleMo : x.sim.dataMoisMo);
    const t = d.tablettes.find((x) => x.sim && Number.isFinite(lu(x)) && lu(x) >= 0);
    // Taille lue sur la carte (inconnue : 1 Go, comme la tablette) ; 0 = sans limite.
    const forfaitMo = moForfait(sim);
    if (forfaitMo) {
      const belles = bellesImages(forfaitMo, qui.fid);
      const h = (q) => dureeTexte(minutesVisio(forfaitMo, q, belles));
      s.push(`forfait internet de ${goTexte(forfaitMo)} par mois, soit environ ${h('nette')} d’appel vidéo par mois s’il ne sert qu’à ça (qualité « Nette » ; ${h('tresNette')} en « Très nette », ${h('econome')} en « Économe »)`);
    }
    if (t) {
      // Ce que la tablette fait MAINTENANT pour les appels (appels.js : 65 %, 70 %, 80 %) : le chat annonçait une image
      // réduite à 56 % (banc IA, 21/12).
      const part = forfaitMo ? Math.round((100 * lu(t)) / forfaitMo) : null;
      const appels = part == null ? '' : part >= 100 ? ', forfait épuisé'
        : part >= 80 ? ', appels vidéo en son seul (sans image) jusqu’au renouvellement'
          : part >= 65 ? ', image des appels vidéo réduite pour tenir jusqu’au renouvellement'
            : ', rien de réduit pour l’instant (l’image des appels vidéo n’est réduite qu’à partir de 65 %)';
      s.push(`internet consommé depuis le début du forfait en cours : ${Math.round(lu(t))} Mo${forfaitMo ? ` sur ${forfaitMo} Mo (${part} %)` : ''}${appels}`);
    }
    // Forfait mensuel : il repart tout seul le même jour chaque mois, sans recharge (Tanguy, 08/12).
    const prochain = prochainRenouvellement({ ...sim, prochaineRecharge: enMillis(sim.prochaineRecharge), activation: enMillis(sim.activation), derniereRecharge: enMillis(sim.derniereRecharge) }, maintenant);
    if (prochain && prochain > maintenant) s.push(`forfait renouvelé tout seul le ${date(prochain)}`);
    if (s.length) l.push(`Carte SIM de la tablette : ${s.join(', ')}.`);
  }

  l.push(...lignesCommande(d.commande && { ...d.commande, sansTablette: !tablette }, maintenant));

  l.push(`Famille : ${d.proches} ${d.proches > 1 ? 'proches' : 'proche'} dans l’appli${responsable && d.enAttente ? `, ${d.enAttente} ${d.enAttente > 1 ? 'demandes' : 'demande'} pour rejoindre en attente (appli : Réglages, « La famille », « Demandes pour rejoindre »)` : ''}.`);
  if (d.veille && typeof d.veille === 'object') {
    // Toujours active (Tanguy, 15/12), heures bornées comme sur la tablette (veilleSure) ; de: 0 = minuit.
    const v = require('./veille').veilleSure(d.veille);
    const h = (x, mn) => (!x && !mn ? 'minuit' : `${x} h${mn ? String(mn).padStart(2, '0') : ''}`);
    l.push(`Écran éteint la nuit : de ${h(v.de, v.deMin)} à ${h(v.a, v.aMin)}.`);
  }
  return l.join('\n');
}

// Consigne qui accompagne la fiche : lue après le bloc du guide mis en cache.
function blocFiche(texte, maintenant) {
  return `# Fiche du compte de la personne (lue à l’instant, ${new Date(maintenant).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).replace(/(^| )1 /, '$11er ')}, heure de Paris)

Ces informations viennent directement du compte de la personne qui écrit : tu peux t’en servir pour répondre (« votre tablette est hors ligne depuis hier soir »), même si tes consignes disent que tu ne peux rien consulter. Tu ne peux toujours rien modifier ni déclencher : pour agir, donne le bouton de l’appli à toucher. N’affirme rien qui n’est pas écrit ici. Ne recopie pas toute la fiche : cite seulement ce qui aide à répondre.

${texte}`;
}

// ---------- Suivi de commande (site) ----------

// Code de commande tel qu'il est affiché (« ABCD-EFGH », casse indifférente) ou collé en majuscules avec au moins un
// chiffre (« ABCD2345 », « ABCD 2345 ») : jamais deux mots ordinaires (« avec deux », « PARTAGER »).
// « peut-etre », « vous-meme » sans accent ne sont pas des codes : tapés après le vrai, ils prenaient sa place (31/12).
const PAS_UN_CODE = ['PEUTETRE', 'VOUSMEME', 'NOUSMEME'];
function codeDans(t) {
  const L = `[${ALPHABET_CODE}]`;
  const tiret = [...t.toUpperCase().matchAll(new RegExp(`(?:^|[^A-Z0-9])(${L}{4})[-‐‑–](${L}{4})(?![A-Z0-9])`, 'g'))].find((m) => !PAS_UN_CODE.includes(m[1] + m[2]));
  if (tiret) return tiret[1] + tiret[2];
  const colle = t.match(new RegExp(`(?:^|[^A-Za-z0-9])(${L}{4}) ?(${L}{4})(?![A-Za-z0-9])`));
  if (colle && /\d/.test(colle[1] + colle[2])) return colle[1] + colle[2];
  return null;
}

// Code de commande (8 caractères, « ABCD-EFGH ») et e-mail écrits par la personne dans ses derniers messages.
function trouverCodeEmail(messages) {
  const textes = (messages || []).filter((m) => m && m.role === 'user' && typeof m.content === 'string').slice(-MESSAGES_FOUILLES).map((m) => m.content);
  let code = null;
  let email = null;
  for (const t of textes.reverse()) {
    if (!email) { const e = t.match(/[^\s@<>()[\]",;:]+@[^\s@<>()[\]",;:]+\.[a-z]{2,}/i); if (e) email = e[0].toLowerCase().replace(/[.]+$/, ''); }
    if (!code) code = codeDans(t);
  }
  return code && email ? { code, email } : null;
}

// Commande dont le code ET l'e-mail correspondent, ou null. Seuls les champs du suivi sont renvoyés.
async function lireCommande(db, { code, email }) {
  const base = db();
  const trouvees = await base.collection('commandes').where('code', '==', code).limit(1).get();
  const doc = trouvees.empty ? null : trouvees.docs[0];
  if (!doc || String(doc.get('email') || '').trim().toLowerCase() !== email) return null;
  return lireDocCommande(base, doc.id);
}

function blocCommande(c, maintenant) {
  if (!c) {
    return '# Suivi de commande\n\nLa personne a donné un code de commande et une adresse e-mail, mais aucune commande ne correspond aux deux ensemble. Dis-le simplement, et demande de vérifier le code et l’adresse sur l’e-mail de confirmation de commande. Ne dis pas lequel des deux ne va pas.';
  }
  const l = lignesCommande(c, maintenant);
  if (c.formule) l.push(surLaBox({ commande: c }) ? LIGNE_BOX : LIGNE_SIM);
  return `# Suivi de commande (lu à l’instant)

La personne a donné le code de commande et l’adresse e-mail de la commande : voici où en est SA commande. Tu peux t’en servir pour répondre, même si tes consignes disent que tu ne peux rien consulter. Tu ne peux rien modifier.

${l.length ? l.join('\n') : 'Commande enregistrée.'}`;
}

// Site, personne qui n'a pas encore donné son code ET son e-mail : comment obtenir le suivi de sa commande.
const CONSIGNE_SUIVI = '# Suivi de commande\n\nSi la personne demande où en est sa commande ou son colis, demande-lui en une phrase le code de commande (8 caractères, par exemple ABCD-EFGH, sur l’e-mail de confirmation de commande) ET l’adresse e-mail utilisée pour la commande, les deux ensemble : tu pourras alors lui dire où en est sa commande. Ne demande jamais d’autre information (adresse, téléphone, numéro de carte).';

module.exports = { surLaBox, CONSIGNE_SUIVI, quiEcrit, lireFamille, resumeFamille, blocFiche, trouverCodeEmail, lireCommande, blocCommande };
module.exports._test = { lignesCommande, ligneTablette, court, enMillis };
