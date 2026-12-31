// Assistant de l'admin : répond aux questions de Tanguy dans la page #aide (web/admin.html), souvent au téléphone :
// l'état réel (« quelle tablette ne répond plus ? », « où en est le colis de X ? », « combien de SIM à renouveler ? »)
// et les « que faire si… » du guide.
//
//   iaAdmin  appel depuis l'admin : { question, historique? } → { ok: true, reponse } ou { ok: false, raison, reponse }
//            historique : les derniers échanges de la même conversation [{ q, r }] (4 au plus), pour « et sa batterie ? ».
//
// Ce que l'IA reçoit : le guide (admin-guide.md, même texte que la page #aide) et une fiche « État de Papote » lue en
// direct et en lecture seule : chiffres en bref, la liste « À faire » (la même que le récap du lundi, gestion.aFaire),
// les lignes de la surveillance qui ne sont pas au vert, chaque tablette (signe de vie, batterie, carte SIM, data),
// chaque commande en cours (colis, suivi, retour attendu), chaque carte SIM (renouvellement, alertes) et les alertes
// envoyées aux familles ces 7 derniers jours.
// Données personnelles : le client n'est nommé que par son prénom et l'initiale de son nom (« Julie M. ») ; jamais de
// téléphone, d'adresse (seulement la ville du point relais), d'e-mail, de numéro de série ni de photo. Toute la fiche
// passe en plus par masquer() : une adresse e-mail ou un numéro de téléphone qui traînerait dans un texte est retiré.
//
// L'IA n'agit jamais : elle répond, et dit quel écran ouvrir et quel bouton toucher. Seuls les liens vers des écrans de
// l'admin (et Stripe, l'état de Firebase) sont gardés dans la réponse ; tout autre lien inventé est retiré.
// La seule écriture est le compteur de questions du jour (iaAdminQuota/{jour}).
// Garde-fous : réservé au badge admin (vérifié ici, côté serveur), 40 questions par jour au total, réponse courte.
// Sans IA (panne, quota atteint), une phrase calme renvoie aux 6 cas du guide, qui marchent sans elle.
// Même clé Anthropic que le chat de support (outils/support/installer-support.bat), jamais dans le dépôt.
// Essai avec la vraie IA sur une fausse base : outils/ia-admin/essai-vrai-modele.js (clé en variable d'environnement).

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { estPass, prochainRenouvellement } = require('./forfait-sim');
const { defineSecret } = require('firebase-functions/params');
const { logger } = require('firebase-functions/v2');
const fs = require('fs');
const path = require('path');

const ANTHROPIC_API_KEY = defineSecret('ANTHROPIC_API_KEY');
// Pour l'e-mail « clé IA refusée » à Papote (cle-ia.js).
const MAIL_MOT_DE_PASSE = defineSecret('MAIL_MOT_DE_PASSE');
const MODELE = 'claude-sonnet-5-6';
const QUOTA_JOUR = 40; // questions par jour, tous admins confondus
const MAX_QUESTION = 500;
const MAX_REPONSE_HISTORIQUE = 1500;
const MAX_ECHANGES = 4; // échanges précédents gardés dans la conversation
// Réponse courte (1 à 3 phrases, ou 2 à 5 étapes), mais la réflexion de l'IA compte aussi dans cette limite.
const MAX_TOKENS = 4000;
const MAX_TABLETTES = 80;
const MAX_COMMANDES = 60;
const MAX_SIMS = 80;
const ALERTES_JOURS = 7;
// Même seuil que l'alerte « ne répond plus » envoyée aux familles le jour (alertes.js, SILENCE_MS).
const SILENCE_MIN = 100;
const JOUR = 864e5;
const GUIDE = fs.readFileSync(path.join(__dirname, 'admin-guide.md'), 'utf8');

const MESSAGE_QUOTA = 'L’aide a assez répondu pour aujourd’hui. Les 6 cas du guide, juste en dessous, donnent les étapes et les bons écrans.';
const MESSAGE_PANNE = 'L’aide ne répond pas pour le moment. Les 6 cas du guide, juste en dessous, donnent les étapes et les bons écrans.';
const MESSAGE_VIDE = 'Je n’ai pas de réponse sûre. Regardez les 6 cas du guide, juste en dessous.';

// Écrans de l'admin que la réponse peut ouvrir (ceux du guide), et les deux sites extérieurs du guide.
const LIENS_FIXES = ['#aide', '#accueil', '#commandes', '#envois', '#clients/liste', '#clients/familles', '#clients/prevenir', '#stock/tablettes', '#stock/sim',
  '#compta/factures', 'https://dashboard.stripe.com', 'https://status.firebase.google.com'];

const CONSIGNES = `Tu es l'assistant de l'espace admin de Papote (tablettes pour seniors prêtées aux familles, avec abonnement et carte SIM). L'administrateur te pose ses questions, souvent depuis son téléphone : réponds court et juste.

Deux sortes de questions :
- Une question sur l'état (combien, laquelle, qui, où en est, quand) : réponds directement en 1 à 3 phrases courtes, avec les chiffres, les noms et les dates exacts lus dans « État de Papote », puis le lien vers la fiche concernée. Pas d'étapes, pas de conseil qu'on ne t'a pas demandé. Si la réponse est « aucune » ou « zéro », dis-le simplement.
- Une question « que faire » : 2 à 5 étapes numérotées (« 1. », « 2. »…), une phrase ou deux chacune, d'après le guide et l'état. Commence directement par la première étape.

Règles :
- Ne compte et ne cite que ce qui est écrit dans « État de Papote ». Pour un total, prends le chiffre de « En bref » quand il y est. Ne devine jamais : si l'information n'y est pas (adresse, téléphone, historique plus ancien, ce que dit le client…), dis-le en une phrase et donne l'écran où la trouver.
- Une tablette « ne répond plus » quand son dernier signe de vie a plus de ${SILENCE_MIN} minutes (c'est écrit sur sa ligne). Une tablette envoyée mais pas encore entrée dans sa famille ne donne pas de signe de vie : ce n'est pas une panne.
- « À renouveler » pour une carte SIM : nos forfaits mensuels repartent tout seuls chaque mois, rien à payer ni à recharger ; seule une ancienne ligne « pass » se recharge à la main. Donne les dates de renouvellement et ce qui demande vraiment une action.
- Le client n'est connu que par son prénom et l'initiale de son nom, et la famille par son nom (« Mamie Jeanne ») : reconnais-les dans la question même écrits autrement.
- Pas de titre, pas de gras, pas de tableau. Dates en jours et heures de Paris, sans l'année si c'est cette année.
- Tu ne peux rien faire toi-même : ne dis jamais que tu as fait, vérifié ou envoyé quelque chose. Dis quel écran ouvrir et quel bouton toucher. N'invente aucun bouton, écran ni délai qui n'est pas dans le guide.
- Pour ouvrir un écran, écris un lien au format [Libellé court](#ecran), seulement avec les adresses de la liste « Liens permis » ; aucun autre lien, aucune adresse web.
- Réponds à la question posée, sans ajouter un autre sujet (une autre panne, une autre carte SIM) qu'on ne t'a pas demandé.
- Pour un total (euros, Mo, nombre), additionne seulement les lignes concernées (un coût mensuel : seulement les cartes SIM actives), refais le calcul avant d'écrire, et donne un seul chiffre : ne te corrige jamais en cours de réponse.
- Pour un comptage du stock ou du parc, ajoute en une courte phrase les cas voisins utiles qui sont dans l'état (à réparer, revenue à vérifier, envoyée mais pas encore dans sa famille).
- Colis livré ou retiré mais tablette toujours pas entrée dans sa famille après plusieurs jours : dis-le clairement et propose d'appeler le client.
- Ne dis jamais qu'une alerte n'est pas partie (ou ne partira pas) sans avoir regardé la liste des alertes de l'état.
- Une date passée et une date à venir ne se confondent pas : compare chaque date à la date de lecture de l'état.
- Si la question n'a rien à voir avec l'admin Papote, réponds en une phrase que tu n'aides que pour l'admin Papote et renvoie au guide [Que faire si…](#aide).`;

// ---------- Règles, sans dépendance (ia-admin.test.js) ----------

function enMillis(v) {
  if (v == null) return null;
  if (typeof v.toMillis === 'function') return v.toMillis();
  if (v instanceof Date) return v.getTime();
  return typeof v === 'number' ? v : null;
}

function ilYA(ms, maintenant) {
  if (!ms) return 'jamais vu';
  const min = Math.max(0, Math.round((maintenant - ms) / 60000));
  if (min < 60) return `il y a ${min} min`;
  if (min < 48 * 60) return `il y a ${Math.round(min / 60)} h`;
  return `il y a ${Math.round(min / 1440)} j`;
}

function dansJours(ms, maintenant) {
  const j = Math.ceil((ms - maintenant) / JOUR);
  if (j < 0) return `fini depuis ${-j} j`;
  if (j === 0) return 'finit aujourd’hui';
  return `finit dans ${j} j`;
}

// « mar. 8 déc. » (heure de Paris), avec l'heure si demandée.
function date(ms, avecHeure = false) {
  if (!ms) return '?';
  return new Date(ms).toLocaleString('fr-FR', {
    timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short', ...(avecHeure ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).replace(/(^| )1 /, '$11er '); // « mar. 1er déc. »
}

// Identifiant sûr dans une adresse #… (ids Firestore, T-001, sub_…).
const idSur = (v) => (typeof v === 'string' && /^[\w.-]{1,80}$/.test(v) ? v : null);
// Texte court sans retour à la ligne ni crochet (un nom ne peut pas fabriquer de lien).
const court = (v, max = 40) => String(v || '').replace(/[\r\n[\]()<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
// Phrase écrite par Papote (« À faire », surveillance) : parenthèses gardées, crochets retirés (aucun lien fabriqué).
const phrase = (v, max = 400) => String(v || '').replace(/[\r\n[\]<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

// « Julie Martin » → « Julie M. » ; « Jean-Pierre de la Tour » → « Jean-Pierre d. » ; une adresse e-mail → null.
function clientCourt(nom) {
  const n = court(nom, 60);
  if (!n || /@/.test(n)) return null;
  const mots = n.split(' ').filter(Boolean);
  if (mots.length < 2) return mots[0] || null;
  return `${mots[0]} ${mots[1].charAt(0).toUpperCase()}.`;
}

// Filet de sécurité sur tout ce qui part chez Anthropic : adresses e-mail et numéros de téléphone retirés.
const RE_EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
const RE_TEL = /(?:\+\d{1,3}[\s.-]?)?\(?\d(?:[\s.\-()]?\d){8,}/g;
const masquer = (t) => String(t || '').replace(RE_EMAIL, '[e-mail masqué]').replace(RE_TEL, '[numéro masqué]');
// Fin d'un numéro de ligne SIM (« …56 ») : assez pour la reconnaître, pas assez pour appeler.
const finNumero = (n) => { const c = String(n || '').replace(/\D/g, ''); return c.length >= 4 ? `…${c.slice(-2)}` : ''; };

const ABONNEMENTS = {
  actif: 'actif', impaye: 'paiement en retard', suspendu: 'en pause (impayé)', resilie: 'résilié', aucun: 'aucun', offert: 'offert',
};
const ETATS_TABLETTE = {
  commandee: 'commandée, pas encore reçue', 'en-stock': 'en stock', preparee: 'préparée', envoyee: 'envoyée, pas encore dans sa famille',
  'chez-client': 'chez le client', 'en-retour': 'en retour', revenue: 'revenue, à vérifier', 'a-reparer': 'à réparer', perdue: 'perdue', 'hors-service': 'hors service',
};
const ETATS_PARTIS = ['envoyee', 'chez-client', 'en-retour'];
const STATUTS_SIM = { commandee: 'commandée, pas encore reçue', stock: 'en stock, pas activée', active: 'active', suspendue: 'suspendue', resiliee: 'résiliée' };
const GENRES_ALERTE = {
  debranchee: 'tablette débranchée', silence: 'tablette qui ne répond plus', 'pas-vue': 'pas vue depuis plusieurs jours',
  'non-vus': 'trois envois de suite pas vus', sos: 'SOS', 'sos-sans-reponse': 'SOS sans réponse', 'appel-manque': 'appel manqué de la tablette',
  'sans-telephone': 'appel sans aucun téléphone joignable', impaye: 'paiement échoué', pause: 'Papote en pause (impayé)', forfait: 'forfait internet presque épuisé',
};

const pluriel = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;

// Une tablette : état, famille, abonnement, signe de vie, batterie, carte SIM et data. liens : fiches citées.
function ligneTablette(t, { familles, membres, sims, commandes }, maintenant, liens) {
  const id = idSur(t.id);
  if (!id) return null;
  const morceaux = [`Tablette ${court(t.ref || id, 20)} [fiche](#tablette/${id})`, ETATS_TABLETTE[t.etat] || court(t.etat, 20)];
  liens.add(`#tablette/${id}`);
  if (t.essai) morceaux.push('tablette d’essai (jamais pour un client)');
  const f = t.fid ? familles.get(t.fid) : null;
  if (f) {
    if (f.nom) morceaux.push(`famille « ${court(f.nom)} »`);
    if (f.statut) morceaux.push(`abonnement ${ABONNEMENTS[f.statut] || court(f.statut, 20)}`);
    const grace = enMillis(f.graceJusqua);
    if (f.statut === 'impaye' && grace) morceaux.push(`mise en pause ${dansJours(grace, maintenant).replace('finit', 'prévue')}`);
  }
  const cid = idSur(t.commande);
  if (cid) {
    const c = commandes.get(cid);
    morceaux.push(`commande ${court((c && c.code) || cid, 20)} [commande](#commande/${cid})`);
    liens.add(`#commande/${cid}`);
    const pause = c && enMillis(c.pauseJusqua);
    if (pause && pause > maintenant) morceaux.push(`pause hospitalisation jusqu'au ${date(pause)}`);
  }
  const m = t.tabletUid ? membres.get(t.tabletUid) : null;
  if (m) {
    const vu = enMillis(m.lastOnline);
    const silence = vu ? (maintenant - vu) / 60000 : Infinity;
    morceaux.push(`dernier signe de vie ${ilYA(vu, maintenant)}${vu ? ` (${date(vu, true)})` : ''}`);
    if (silence > SILENCE_MIN && t.etat === 'chez-client') morceaux.push('NE RÉPOND PLUS');
    if (typeof m.batterie === 'number') morceaux.push(`batterie ${Math.round(m.batterie)} %${m.enCharge ? ' en charge' : ' sur batterie'}`);
  } else if (t.etat === 'chez-client') {
    morceaux.push('pas de signe de vie connu');
  } else if (t.batterie && typeof t.batterie.niveau === 'number') {
    morceaux.push(`dernier relevé de batterie ${Math.round(t.batterie.niveau)} %`);
  }
  if (t.usure) morceaux.push(court(t.usure, 60));
  if (t.notes && !ETATS_PARTIS.includes(t.etat)) morceaux.push(`note : ${court(t.notes, 80)}`);
  const sid = idSur(t.simId);
  if (sid) {
    const s = sims.get(sid) || {};
    const sim = [`carte SIM ${sid}${s.operateur ? ` ${court(s.operateur, 20)}` : ''} [carte SIM](#sim/${sid})`];
    liens.add(`#sim/${sid}`);
    if (s.statut) sim.push(STATUTS_SIM[s.statut] || court(s.statut, 20));
    const forfaitMo = Number.isFinite(s.go) ? Math.round(s.go * 1000) : null;
    // Un seul compteur, celui de la tablette depuis le dernier renouvellement (sinon depuis le 1er du mois).
    const cycle = m && Number.isFinite(m.dataCycleMo) && m.dataCycleMo >= 0;
    const lu = m ? (cycle ? m.dataCycleMo : m.dataMoisMo) : null;
    const mo = Number.isFinite(lu) && lu >= 0 ? Math.round(lu) : null;
    if (mo != null) sim.push(`data utilisée ${mo} Mo${forfaitMo ? ` sur ${forfaitMo} Mo` : ''} ${cycle ? 'depuis le dernier renouvellement' : 'ce mois-ci'}`);
    const fin = finForfait(s, maintenant);
    if (fin) sim.push(estPass(s) ? `pass rechargé à la main, fin ${dansJours(fin, maintenant)}` : `prochain renouvellement automatique du forfait le ${new Date(fin).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }).replace(/(^| )1 /, '$11er ')}`);
    morceaux.push(sim.join(', '));
  }
  return `- ${morceaux.join(' · ')}`;
}

function finForfait(s, maintenant) {
  return prochainRenouvellement({ ...s, prochaineRecharge: enMillis(s.prochaineRecharge), activation: enMillis(s.activation), derniereRecharge: enMillis(s.derniereRecharge) }, maintenant);
}

// État du parc (tablettes parties chez un client) : gardé pour les essais et les appels qui n'ont que ça.
// Renvoie { texte, liens } : liens = les fiches citées, permises dans la réponse en plus des écrans fixes.
function resumeParc({ stock = [], familles = new Map(), membres = new Map(), sims = new Map(), commandes = new Map() }, maintenant) {
  const liens = new Set();
  const lignes = stock.filter((t) => ETATS_PARTIS.includes(t.etat)).slice(0, MAX_TABLETTES)
    .map((t) => ligneTablette(t, { familles, membres, sims, commandes }, maintenant, liens)).filter(Boolean);
  return { texte: lignes.length ? lignes.join('\n') : '(aucune tablette chez un client)', liens: [...liens] };
}

// Où en est une commande, en une ligne (colis, suivi, entrée dans la famille, retour).
function etapeCommande(c, maintenant) {
  const envoi = enMillis(c.envoyeeLe);
  const relie = enMillis(c.tabletteRelieeLe);
  const dansFamille = c.famillePreparee ? !!relie : !!c.fid;
  if (c.expedition === 'annulee') return `annulée${c.annulation && enMillis(c.annulation.le) ? ` le ${date(enMillis(c.annulation.le))}` : ''}${c.remboursement ? `, remboursement ${court(c.remboursement.statut, 20)}` : ''}`;
  if (c.expedition === 'paiement-en-attente') return `payée par prélèvement, paiement pas encore confirmé (commande du ${date(enMillis(c.creeLe))})`;
  if (c.expedition === 'a-preparer') return `à préparer et envoyer (commande du ${date(enMillis(c.creeLe))}, ${ilYA(enMillis(c.creeLe), maintenant)})`;
  if (c.expedition !== 'envoyee') return court(c.expedition || 'état inconnu', 30);
  const morceaux = [c.remise === 'main-propre' ? `remise en main propre le ${date(envoi)}` : `colis parti le ${date(envoi)} (${ilYA(envoi, maintenant)})`];
  const aller = c.etiquettes && c.etiquettes.aller;
  if (c.suivi) morceaux.push(`suivi Mondial Relay ${court(c.suivi, 30)}`);
  if (aller && aller.etape) morceaux.push(`dernier état du transporteur : « ${court(aller.etape, 60)} »`);
  if (aller && aller.retourExpediteur) morceaux.push('colis revenu chez Papote (jamais retiré)');
  const recu = enMillis(c.recuLe);
  if (recu) morceaux.push(`${c.remise === 'main-propre' ? 'remise' : 'colis retiré'} le ${date(recu)}`);
  morceaux.push(dansFamille ? `tablette entrée dans la famille${relie ? ` le ${date(relie)}` : ''}` : 'tablette pas encore entrée dans la famille');
  return morceaux.join(', ');
}

// Une commande en cours : client (prénom + initiale), famille, étape, retour attendu, impayés.
function ligneCommande(c, maintenant, liens) {
  const id = idSur(c.id);
  if (!id) return null;
  liens.add(`#commande/${id}`);
  const morceaux = [`Commande ${court(c.code || id, 20)} [commande](#commande/${id})`];
  const qui = clientCourt(c.nom);
  if (qui) morceaux.push(`client ${qui}`);
  if (c.famille) morceaux.push(`famille « ${court(c.famille)} »`);
  if (c.offerte) morceaux.push('offerte');
  if (c.formule) morceaux.push(c.formule === 'wifi' ? 'formule Wi-Fi' : 'formule Tout compris (avec SIM)');
  if (c.ville) morceaux.push(`point relais à ${court(c.ville, 40)}`);
  if (c.abonnement) morceaux.push(`abonnement ${ABONNEMENTS[c.abonnement] || court(c.abonnement, 20)}`);
  morceaux.push(etapeCommande(c, maintenant));
  if (c.tablette) morceaux.push(`tablette ${court(c.tablette, 20)}`);
  const r = c.restitution;
  if (r && r.statut) {
    const avant = enMillis(r.avant);
    morceaux.push(r.statut === 'attendue' ? `tablette à récupérer${avant ? ` avant le ${date(avant)}` : ''}` : `retour : ${court(r.statut, 20)}`);
  }
  if (c.remplacement && c.remplacement.statut) morceaux.push(`remplacement ${court(c.remplacement.statut, 20)}${c.remplacement.raison ? ` (${court(c.remplacement.raison, 40)})` : ''}`);
  const pause = enMillis(c.pauseJusqua);
  if (pause && pause > maintenant) morceaux.push(`pause hospitalisation jusqu'au ${date(pause)}`);
  if (c.dernierMois && c.dernierMois.statut === 'echec') morceaux.push('dernier mois refusé par la banque');
  if (require('./contestations').ouvertes(c).length) morceaux.push('prélèvement contesté');
  return `- ${morceaux.join(' · ')}`;
}

// Une commande « en cours » : pas annulée depuis plus de 30 jours, pas finie (résiliée avec la tablette rendue).
function enCours(c, maintenant) {
  if (c.expedition === 'annulee') return (maintenant - (enMillis(c.annulation && c.annulation.le) || enMillis(c.creeLe) || 0)) < 30 * JOUR;
  const rendue = c.restitution && ['rendue', 'facturee'].includes(c.restitution.statut);
  return !(rendue && ['resilie', 'canceled'].includes(c.abonnement));
}

// Une carte SIM : opérateur, fin du numéro, statut, tablette et famille, forfait, renouvellement, alertes.
function ligneSim(s, { tablettesParSim, familles }, maintenant, liens, alertesSim) {
  const id = idSur(s.id);
  if (!id) return null;
  liens.add(`#sim/${id}`);
  const morceaux = [`Carte SIM ${id} [carte SIM](#sim/${id})`];
  if (s.operateur) morceaux.push(`${court(s.operateur, 20)} ${finNumero(s.numero)}`.trim());
  morceaux.push(STATUTS_SIM[s.statut] || court(s.statut || 'statut inconnu', 20));
  const t = tablettesParSim.get(id);
  if (t) {
    const f = t.fid ? familles.get(t.fid) : null;
    morceaux.push(`dans la tablette ${court(t.ref || t.id, 20)}${f && f.nom ? ` (famille « ${court(f.nom)} »)` : ''}`);
  } else if (s.statut === 'active') {
    morceaux.push('reliée à aucune tablette');
  }
  if (Number.isFinite(s.go)) morceaux.push(`${s.go} Go ${estPass(s) ? 'par pass' : 'par mois'}`);
  if (s.prix != null) morceaux.push(`${(s.prix / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €`);
  if (s.statut === 'active') {
    const fin = finForfait(s, maintenant);
    if (fin) morceaux.push(estPass(s) ? `pass à recharger à la main, fin ${dansJours(fin, maintenant)} (${date(fin)})` : `prochain renouvellement automatique le ${date(fin)}`);
  }
  if (s.statut === 'stock' && enMillis(s.activerAvant)) morceaux.push(`à activer avant le ${date(enMillis(s.activerAvant))}`);
  const alertes = alertesSim ? alertesSim({ ...s, cb: null, finPromo: enMillis(s.finPromo), activerAvant: enMillis(s.activerAvant), prochaineRecharge: enMillis(s.prochaineRecharge) }, maintenant) : [];
  if (alertes.length) morceaux.push(`à regarder : ${alertes.join(', ')}`);
  return `- ${morceaux.join(' · ')}`;
}

// Coût mensuel des cartes SIM actives, déjà additionné : l'IA se trompait dans l'addition (banc du 21/12).
function coutSimsActives(listeSims) {
  const actives = listeSims.filter((s) => s.statut === 'active');
  const avecPrix = actives.filter((s) => Number.isFinite(Number(s.prix)) && s.prix != null);
  const euros = (c) => `${(c / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €`;
  if (!actives.length) return 'Coût mensuel des cartes SIM actives : aucune carte active';
  const total = avecPrix.reduce((t, s) => t + Number(s.prix), 0);
  const sansPrix = actives.length - avecPrix.length;
  return `Coût mensuel des cartes SIM actives (total déjà calculé, ne pas le refaire) : ${euros(total)} pour ${pluriel(avecPrix.length, 'carte', 'cartes')} (${avecPrix.map((s) => `${s.id} ${euros(Number(s.prix))}`).join(', ')})${sansPrix ? ` ; ${pluriel(sansPrix, 'carte active sans prix connu', 'cartes actives sans prix connu')}` : ''}`;
}

// La fiche « État de Papote » envoyée à l'IA. donnees : lu par lireEtat (ou fabriqué par les essais).
// regles : { aFaire, alertesSim } de gestion.js (fournis par lireEtat ; absents dans certains essais).
// Renvoie { texte, liens }.
function resumeEtat(d, maintenant) {
  const liens = new Set();
  const stock = d.stock || [];
  const familles = d.familles || new Map();
  const membres = d.membres || new Map();
  const sims = d.sims || new Map();
  const commandes = d.commandes || new Map();
  const listeCommandes = [...commandes.values()];
  const listeSims = [...sims.values()];
  const tablettesParSim = new Map(stock.filter((t) => idSur(t.simId)).map((t) => [t.simId, t]));
  const sections = [];

  // En bref : les totaux, déjà comptés (l'IA ne compte pas elle-même).
  const compter = (liste, cle) => liste.reduce((m, x) => m.set(x[cle], (m.get(x[cle]) || 0) + 1), new Map());
  const parEtat = compter(stock.filter((t) => !t.essai), 'etat');
  const chezClient = stock.filter((t) => t.etat === 'chez-client' && !t.essai);
  const muettes = chezClient.filter((t) => {
    const m = t.tabletUid && membres.get(t.tabletUid);
    const vu = m && enMillis(m.lastOnline);
    return m && (!vu || (maintenant - vu) / 60000 > SILENCE_MIN);
  });
  const parStatutFamille = compter([...familles.values()], 'statut');
  const parStatutSim = compter(listeSims, 'statut');
  const enCoursListe = listeCommandes.filter((c) => enCours(c, maintenant));
  const aPreparer = listeCommandes.filter((c) => c.expedition === 'a-preparer');
  const enRoute = listeCommandes.filter((c) => c.expedition === 'envoyee' && !(c.famillePreparee ? c.tabletteRelieeLe : c.fid));
  const aRecuperer = listeCommandes.filter((c) => c.restitution && ['attendue', 'echec'].includes(c.restitution.statut));
  const renouv7 = listeSims.filter((s) => s.statut === 'active').map((s) => ({ s, fin: finForfait(s, maintenant) }))
    .filter(({ fin }) => fin && fin - maintenant <= 7 * JOUR).sort((a, b) => a.fin - b.fin);
  const passARecharger = listeSims.filter((s) => s.statut === 'active' && estPass(s)).length;
  const liste = (m, noms) => [...m.entries()].filter(([, n]) => n).map(([k, n]) => `${noms[k] || k || 'sans état'} : ${n}`).join(', ') || 'aucune';
  sections.push(['En bref', [
    `Familles (abonnement) : ${liste(parStatutFamille, ABONNEMENTS)}`,
    `Tablettes (hors tablettes d'essai) : ${liste(parEtat, ETATS_TABLETTE)}`,
    `Tablettes chez un client qui ne répondent plus (plus de ${SILENCE_MIN} min sans signe de vie) : ${muettes.length ? muettes.map((t) => `${court(t.ref || t.id, 20)}${t.fid && familles.get(t.fid) ? ` (${court(familles.get(t.fid).nom)})` : ''}`).join(', ') : 'aucune'}`,
    `Cartes SIM : ${liste(parStatutSim, STATUTS_SIM)}`,
    coutSimsActives(listeSims),
    `Renouvellements automatiques de forfait SIM dans les 7 prochains jours : ${renouv7.length ? renouv7.map(({ s, fin }) => `${s.id} le ${date(fin)}`).join(', ') : 'aucun'}${passARecharger ? ` ; ${pluriel(passARecharger, 'ancienne ligne « pass » à recharger à la main', 'anciennes lignes « pass » à recharger à la main')}` : ' ; aucune ligne à recharger à la main'}`,
    `Commandes : à préparer : ${aPreparer.length}, colis en route (tablette pas encore dans sa famille) : ${enRoute.length}, tablettes à récupérer : ${aRecuperer.length}`,
  ]]);

  // À faire : la même liste que l'accueil et le récap du lundi (gestion.aFaire).
  if (Array.isArray(d.aFaire)) sections.push(['À faire (même liste que le récap du lundi)', d.aFaire.length ? d.aFaire.map((l) => phrase(l)) : ['Rien, tout est à jour.']]);

  // Surveillance (carte « État de Papote » de l'accueil) : seulement ce qui n'est pas au vert.
  if (d.surveillance && Array.isArray(d.surveillance.lignes)) {
    const pasOk = d.surveillance.lignes.filter((l) => l && l.etat !== 'ok');
    sections.push(['Surveillance de Papote (carte « État de Papote » de l’accueil)', pasOk.length
      ? pasOk.map((l) => `${phrase(l.titre, 60)} : ${l.etat === 'panne' ? 'EN PANNE' : 'à surveiller'}. ${phrase(l.texte, 300)}`)
      : ['Tout est au vert (tâches automatiques, tablettes, notifications, e-mails, paiements, IA, sauvegarde).']]);
  }

  // Tablettes : d'abord celles chez les clients ou en route, puis le reste du stock.
  const ordre = (t) => (ETATS_PARTIS.includes(t.etat) ? 0 : 1);
  const tablettes = [...stock].sort((a, b) => ordre(a) - ordre(b) || String(a.ref || a.id).localeCompare(String(b.ref || b.id)))
    .slice(0, MAX_TABLETTES).map((t) => ligneTablette(t, { familles, membres, sims, commandes }, maintenant, liens)).filter(Boolean);
  sections.push(['Tablettes', tablettes.length ? tablettes : ['(aucune tablette)']]);

  const lignesCommandes = enCoursListe.sort((a, b) => (enMillis(b.creeLe) || 0) - (enMillis(a.creeLe) || 0)).slice(0, MAX_COMMANDES)
    .map((c) => ligneCommande(c, maintenant, liens)).filter(Boolean);
  sections.push(['Commandes en cours (les plus récentes d’abord)', lignesCommandes.length ? lignesCommandes : ['(aucune commande en cours)']]);

  const lignesSims = listeSims.filter((s) => s.statut !== 'resiliee').slice(0, MAX_SIMS)
    .map((s) => ligneSim(s, { tablettesParSim, familles }, maintenant, liens, d.alertesSim)).filter(Boolean);
  const resiliees = listeSims.filter((s) => s.statut === 'resiliee').length;
  if (resiliees) lignesSims.push(`- (et ${pluriel(resiliees, 'carte résiliée', 'cartes résiliées')}, plus utilisée${resiliees > 1 ? 's' : ''})`);
  sections.push(['Cartes SIM', lignesSims.length ? lignesSims : ['(aucune carte SIM)']]);

  if (Array.isArray(d.alertes)) {
    const lignes = d.alertes.slice(0, 40).map((a) => {
      const f = a.fid ? familles.get(a.fid) : null;
      const fiche = a.tablette && stock.find((t) => t.tabletUid === a.tablette);
      return `- ${date(enMillis(a.le), true)} · ${GENRES_ALERTE[a.genre] || court(a.genre, 40)} · famille « ${court((f && f.nom) || a.fid || '?')} »${fiche ? ` · tablette ${court(fiche.ref || fiche.id, 20)}` : ''}${a.telephones != null ? ` · ${pluriel(a.telephones, 'téléphone prévenu', 'téléphones prévenus')}` : ''}`;
    });
    sections.push([`Alertes envoyées aux familles ces ${ALERTES_JOURS} derniers jours (les plus récentes d’abord)`, lignes.length ? lignes : ['Aucune.']]);
  }

  const texte = masquer(sections.map(([titre, lignes]) => `## ${titre}\n\n${lignes.map((l) => (l.startsWith('- ') ? l : `- ${l}`)).join('\n')}`).join('\n\n'));
  return { texte, liens: [...liens] };
}

// Question tapée par l'admin : courte, et sans e-mail ni numéro de téléphone collé par mégarde.
function nettoyerQuestion(q, max = MAX_QUESTION) {
  if (typeof q !== 'string') return '';
  return q.replace(/[\u0000-\u001f]+/g, ' ')
    .replace(RE_EMAIL, '[e-mail masqué]')
    .replace(RE_TEL, '[numéro masqué]')
    .replace(/\s+/g, ' ').trim().slice(0, max);
}

// Échanges précédents envoyés par la page : 4 au plus, chacun nettoyé et raccourci ; le reste est ignoré.
function nettoyerHistorique(h) {
  if (!Array.isArray(h)) return [];
  return h.slice(-20).map((e) => ({
    q: nettoyerQuestion(e && e.q),
    r: nettoyerQuestion(e && typeof e.r === 'string' ? e.r.replace(/\n/g, ' ⏎ ') : '', MAX_REPONSE_HISTORIQUE).replace(/ ⏎ /g, '\n'),
  })).filter((e) => e.q.length >= 3 && e.r).slice(-MAX_ECHANGES);
}

// Réponse de l'IA : liens permis gardés, tout autre lien remplacé par son libellé, adresses nues retirées.
function filtrerLiens(texte, permis) {
  const ok = new Set(permis);
  return String(texte || '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    // Une paire de parenthèses permise dans l'adresse (javascript:alert(1)) : retirée en entier.
    .replace(/\[([^\]\n]{1,80})\]\(\s*((?:[^()\s]|\([^()\s]*\))+)\s*\)/g, (_, libelle, href) => (ok.has(href) ? `[${libelle}](${href})` : libelle))
    // Adresses nues (https://…, www.…) hors des liens gardés : retirées, la ponctuation qui les suit reste.
    .replace(/(^|[^(\w])(?:https?:\/\/|www\.)[^\s()]*?(?=[.,;:!?]*(?:\s|$))/g, (tout, avant) => avant)
    .replace(/[ \t]{2,}/g, ' ').replace(/ +([.,])/g, '$1').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

// Compteur du jour (seule écriture de la fonction) : false si le quota est atteint ou si le compteur est illisible.
async function quotaOk(db, maintenant) {
  const jour = new Date(maintenant).toISOString().slice(0, 10);
  const ref = db.doc(`iaAdminQuota/${jour}`);
  return db.runTransaction(async (t) => {
    const s = await t.get(ref);
    const n = ((s.exists && s.get('n')) || 0) + 1;
    if (n > QUOTA_JOUR) return false;
    t.set(ref, { n, expire: new Date(maintenant + 7 * JOUR) }, { merge: true });
    return true;
  }).catch((e) => {
    logger.warn('Compteur de l’IA admin indisponible, question refusée', e.message);
    return false;
  });
}

// Une commande telle que l'IA la voit : aucun e-mail, téléphone, adresse (seulement la ville du relais), id Stripe.
function commandeVue(id, c, familles) {
  const f = c.fid ? familles.get(c.fid) : null;
  return {
    id, code: c.code || null, nom: clientCourt(c.nom), famille: f ? f.nom || null : null, fid: c.fid || null,
    formule: c.formule || null, tablette: null, expedition: c.expedition || null, suivi: c.suivi || null,
    envoyeeLe: c.envoyeeLe || null, creeLe: c.creeLe || null, famillePreparee: c.famillePreparee === true, tabletteRelieeLe: c.tabletteRelieeLe || null,
    abonnement: (f && f.statut) || c.statutStripe || null, remise: c.remise || null, recuLe: (c.preparation && c.preparation.recuLe) || null,
    preparation: c.preparation && c.preparation.recuLe ? { recuLe: c.preparation.recuLe } : null,
    ville: (c.livraison && c.livraison.ville) || null,
    etiquettes: c.etiquettes && c.etiquettes.aller ? { aller: { colis: c.etiquettes.aller.colis || null, etape: c.etiquettes.aller.etape || null, retourExpediteur: c.etiquettes.aller.retourExpediteur === true } } : null,
    restitution: c.restitution ? { statut: c.restitution.statut || null, avant: c.restitution.avant || null } : null,
    remplacement: c.remplacement ? { statut: c.remplacement.statut || null, raison: c.remplacement.raison || null } : null,
    remboursement: c.remboursement ? { statut: c.remboursement.statut || null } : null,
    annulation: c.annulation ? { le: c.annulation.le || null } : null,
    dernierMois: c.dernierMois ? { statut: c.dernierMois.statut || null } : null,
    contestations: Array.isArray(c.contestations) ? c.contestations.map((x) => ({ montant: x.montant || 0, issue: x.issue || null, regleeLe: x.regleeLe || null })) : null,
    pauseJusqua: (c.pause && c.pause.jusqua) || null, offerte: c.offerte === true,
    // Pour la liste « À faire » (gestion.aFaire) seulement.
    alerteConnexion: c.alerteConnexion || null, premierRepousseLe: c.premierRepousseLe || null,
  };
}

// Lecture seule de tout ce que la fiche cite. Chaque lecture secondaire qui échoue est simplement laissée de côté.
async function lireEtat(db, maintenant, { gestion = () => require('./gestion').regles } = {}) {
  const peutEtre = (p, defaut) => Promise.resolve().then(p).catch((e) => { logger.warn('IA admin : lecture partielle', e.message); return defaut; });
  const [stockSnap, famillesSnap, simsSnap, commandesSnap] = await Promise.all([
    db.collection('stock').get(),
    db.collection('families').select('name', 'abonnement.statut', 'abonnement.graceJusqua', 'abonnement.suspenduLe', 'abonnement.resiliationLe', 'abonnement.majLe').get().then(require('./compte-demo').sansDemo),
    db.collection('sims').get(),
    db.collection('commandes').get(),
  ]);
  const familles = new Map(famillesSnap.docs.map((d) => [d.id, {
    id: d.id, nom: d.get('name') || null, statut: d.get('abonnement.statut') || null, graceJusqua: d.get('abonnement.graceJusqua') || null,
    suspenduLe: d.get('abonnement.suspenduLe') || null, resiliationLe: d.get('abonnement.resiliationLe') || null, majLe: d.get('abonnement.majLe') || null,
  }]));
  const stock = stockSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const sims = new Map(simsSnap.docs.map((d) => [d.id, { id: d.id, ...d.data() }]));
  const commandes = new Map(commandesSnap.docs.map((d) => [d.id, commandeVue(d.id, d.data(), familles)]));
  for (const t of stock) if (t.commande && commandes.has(t.commande)) commandes.get(t.commande).tablette = t.ref || t.id;
  const jumelees = stock.filter((t) => idSur(t.fid) && idSur(t.tabletUid));
  const champsMembre = ['lastOnline', 'battery.level', 'battery.charging', 'sim.dataMoisMo', 'sim.dataCycleMo'];
  const [docsMembres, alertes, surveillance, courriels, sauvegarde, pannesSim, declarations, automatique, depenses, accessoires] = await Promise.all([
    peutEtre(() => (jumelees.length ? db.getAll(...jumelees.map((t) => db.doc(`families/${t.fid}/members/${t.tabletUid}`)), { fieldMask: champsMembre }) : []), []),
    peutEtre(async () => (await db.collection('alertes').where('le', '>', new Date(maintenant - ALERTES_JOURS * JOUR)).orderBy('le', 'desc').limit(200).get())
      .docs.map((d) => ({ genre: d.get('genre'), le: d.get('le'), fid: d.get('fid'), tablette: d.get('tablette'), telephones: d.get('telephones') ?? null })), null),
    peutEtre(() => require('./surveillance').etatPourAdmin(db, { maintenant }), null),
    peutEtre(() => require('./courriels-perdus').enAttente(db), []),
    peutEtre(async () => { const s = await db.doc(require('./sauvegarde-alerte').DOCUMENT).get(); return s.exists ? s.data() : null; }, null),
    peutEtre(async () => { const s = await db.doc(require('./sim-hors-service').DOCUMENT).get(); return s.exists ? s.data() : null; }, null),
    peutEtre(() => require('./declaration').lireAFaire(db), []),
    peutEtre(async () => { const s = await db.doc('gestion/automatique').get(); return s.exists ? s.data() : null; }, null),
    peutEtre(async () => (await db.collection('depenses').get()).docs.map((d) => d.data()), []),
    peutEtre(async () => (await db.collection('accessoires').get()).docs.map((d) => d.data()), []),
  ]);
  const membres = new Map(jumelees.map((t, i) => [t.tabletUid, docsMembres[i] && docsMembres[i].exists ? {
    lastOnline: docsMembres[i].get('lastOnline'), batterie: docsMembres[i].get('battery.level'),
    enCharge: docsMembres[i].get('battery.charging') === true, dataMoisMo: docsMembres[i].get('sim.dataMoisMo'),
    dataCycleMo: docsMembres[i].get('sim.dataCycleMo'),
  } : null]).filter(([, m]) => m));
  // La liste « À faire » du récap du lundi (gestion.aFaire), avec les commandes telles que l'IA les voit.
  const regles = await peutEtre(gestion, null);
  const aFaire = regles && regles.aFaire ? await peutEtre(() => regles.aFaire({
    commandes: [...commandes.values()].map((c) => ({ ...c, email: null })), stock, depenses, automatique, maintenant,
    sims: [...sims.values()], accessoires, familles: [...familles.values()],
    courriels: courriels.map((c) => ({ ...c, a: null, nom: clientCourt(c.nom) })), sauvegarde, pannesSim, declarations,
  }), null) : null;
  return { stock, familles, membres, sims, commandes, alertes, surveillance, aFaire, alertesSim: regles && regles.alertesSim };
}

function quand(maintenant) {
  return new Date(maintenant).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(/(^| )1 /, '$11er ');
}

// Requête envoyée à Anthropic : consignes et guide fixes (mis en cache), puis l'état de Papote, les échanges
// précédents et la question.
function requete(question, etat, maintenant, historique = []) {
  const liens = [...LIENS_FIXES, ...etat.liens];
  const messages = [];
  for (const e of historique) messages.push({ role: 'user', content: e.q }, { role: 'assistant', content: e.r });
  messages.push({ role: 'user', content: question });
  return {
    model: MODELE,
    max_tokens: MAX_TOKENS,
    // Pas de champ « thinking » : la réflexion de Sonnet 5.6 ne se coupe plus (« disabled » et « between_tools » =
    // erreur 400 à chaque question). L'effort bas la garde courte.
    output_config: { effort: 'low' },
    system: [
      { type: 'text', text: CONSIGNES },
      { type: 'text', text: GUIDE, cache_control: { type: 'ephemeral' } },
      // Après le bloc mis en cache : l'état change sans invalider le cache du guide.
      { type: 'text', text: `# État de Papote, lu le ${quand(maintenant)} (heure de Paris)\n\n${etat.texte}\n\n# Liens permis\n\n${liens.join('\n')}` },
    ],
    messages,
  };
}

// Traitement d'une question, dépendances fournies (base, client Anthropic) pour les tests.
function creer({ db, client, maintenant = () => Date.now(), signalerCle = require('./cle-ia').signalerCleIA, gestion }) {
  return async (request) => {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Connectez-vous.');
    if (!request.auth.token || request.auth.token.admin !== true) throw new HttpsError('permission-denied', 'Réservé à l\'administrateur.');
    await require('./droits-admin').exigerFiche(request, 'iaAdmin', db(), HttpsError); // retirée de l'admin : plus rien
    const question = nettoyerQuestion(request.data && request.data.question);
    if (question.length < 3) throw new HttpsError('invalid-argument', 'Écrivez votre question.');
    const historique = nettoyerHistorique(request.data && request.data.historique);
    const t = maintenant();
    if (!(await quotaOk(db(), t))) return { ok: false, raison: 'quota', reponse: MESSAGE_QUOTA };
    let etat = { texte: '(état de Papote illisible pour le moment)', liens: [] };
    try {
      etat = resumeEtat(await lireEtat(db(), t, gestion ? { gestion } : {}), t);
    } catch (e) {
      logger.warn('IA admin : état illisible', e.message);
    }
    const corps = requete(question, etat, t, historique);
    try {
      const r = await client().messages.create(corps);
      await require('./credits').compter(db(), r.usage, t);
      const brut = r.stop_reason === 'refusal' ? '' : (r.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
      const reponse = filtrerLiens(brut, [...LIENS_FIXES, ...etat.liens]);
      if (!reponse) return { ok: false, raison: 'vide', reponse: MESSAGE_VIDE };
      return { ok: true, reponse };
    } catch (e) {
      logger.error('IA admin', e.message || e);
      // Clé refusée (401/403) : alerte à Papote, au plus une fois par 24 h (cle-ia.js). Ne lève jamais d'erreur.
      await signalerCle(e, { source: 'l\'IA de l\'admin', db });
      return { ok: false, raison: 'indisponible', reponse: MESSAGE_PANNE };
    }
  };
}

let anthropic;
exports.iaAdmin = onCall({ secrets: [ANTHROPIC_API_KEY, MAIL_MOT_DE_PASSE], maxInstances: 2, timeoutSeconds: 60 }, creer({
  db: () => require('./base').db(),
  client: () => {
    if (!anthropic) anthropic = new (require('@anthropic-ai/sdk'))({ apiKey: ANTHROPIC_API_KEY.value(), maxRetries: 1, timeout: 40_000 });
    return anthropic;
  },
}));

exports._test = {
  creer, resumeParc, resumeEtat, lireEtat, nettoyerQuestion, nettoyerHistorique, filtrerLiens, requete, quotaOk, clientCourt, masquer,
  LIENS_FIXES, QUOTA_JOUR, MESSAGE_QUOTA, MESSAGE_PANNE, GUIDE, CONSIGNES, SILENCE_MIN,
};
