// Page « Services » de l'admin (Tanguy, 21/12) : chaque service payant ou limité dont Papote dépend (crédit Claude,
// domaine et SMS OVH, Postmark, Google Cloud…), avec son prix, sa limite et son échéance. Tanguy note
// l'échéance, l'admin la rappelle dans « À faire » avant qu'elle tombe. Seul le solde des SMS est lu chez OVH (credits.js).
//
// Base : services/{id}. La liste de départ (DEPART) est montrée tant qu'un service n'a pas été modifié ; une fiche
// modifiée est écrite sous le même id, une fiche retirée garde { retire: true } pour ne pas revenir.
// Chaque service payant a sa dépense (Tanguy, 24/12) : reliée toute seule par le vendeur (serviceDe), rien n'est écrit.
// Champ `service` d'une dépense : seulement le choix fait à la main (id d'ici, ou 'aucun').

const JOUR = 864e5;
// Jours avant l'échéance où la ligne « À faire » apparaît, quand le renouvellement n'est pas automatique.
const PREVENIR_JOURS = 30;

// Comment un service se paie. Une dépense est attendue pour les quatre premiers ; tous les mois ou tous les ans pour les
// deux premiers, une fois pour toutes pour les deux autres (crédit, usage : le montant et la date varient).
const PAIEMENTS = {
  mois: 'Chaque mois', an: 'Une fois par an', avance: 'D\'avance (crédit)', usage: 'À l\'usage',
  gratuit: 'Gratuit', inclus: 'Compris dans un autre service', retenu: 'Retenu sur les paiements des clients',
};
const PAYANTS = ['mois', 'an', 'avance', 'usage'];
// Jours laissés pour recevoir la facture avant la ligne « À faire » (Tanguy, 24/12 : « j'ai pas encore les factures »).
const DELAI_DEPENSE_JOURS = 7;
// La liste de départ n'a pas de date de création : le délai part du jour où ce lien a été décidé.
const DEPART_LE = Date.UTC(2026, 11, 24, 11);

// Liste de départ, d'après « Les limites qui pourraient bloquer Papote » (21/12). Échéances à remplir par Tanguy.
const DEPART = [
  { id: 'ovh-domaine', paiement: 'an', nom: 'Nom de domaine mapapote.fr', fournisseur: 'OVH', sert: 'Site, appli, e-mails et connexion', prix: 'Environ 10 € par an', limite: 'Renouvelé chaque année', siBloque: 'Tout tombe : site, appli, e-mails, connexion', auto: false, lien: 'https://www.ovh.com/manager/' },
  { id: 'ovh-sms', paiement: 'avance', nom: 'SMS des codes', fournisseur: 'OVH', sert: 'Code de vérification du numéro de portable', prix: 'Crédit payé d\'avance', limite: 'Crédit SMS', siBloque: 'Plus de code de vérification du numéro', auto: false, lien: 'https://www.ovh.com/manager/' },
  { id: 'ovh-mail', paiement: 'inclus', nom: 'Boîte contact@', fournisseur: 'OVH', sert: 'Messages des familles, factures des fournisseurs', prix: 'Avec le domaine', limite: 'Taille de la boîte limitée', siBloque: 'Les factures fournisseurs n\'arrivent plus', auto: true, lien: 'https://www.ovh.com/manager/' },
  { id: 'anthropic', paiement: 'avance', nom: 'Crédit Claude', fournisseur: 'Anthropic', sert: 'Chat d\'aide, aide de l\'admin, lecture des factures', prix: 'Payé d\'avance', limite: '300 questions par jour au chat (notre code)', siBloque: 'Le chat dit « indisponible »', auto: true, lien: 'https://console.anthropic.com/settings/billing' },
  { id: 'postmark', paiement: 'mois', nom: 'E-mails automatiques', fournisseur: 'Postmark', sert: 'Tous les e-mails envoyés par Papote', prix: '15 $ par mois', limite: '10 000 e-mails par mois, puis 1,80 $ les 1 000', siBloque: 'Rien ne bloque : le surplus est payé', auto: true, lien: 'https://account.postmarkapp.com/' },
  { id: 'google-cloud', paiement: 'usage', nom: 'Serveur, base et photos', fournisseur: 'Google Cloud (Firebase)', sert: 'Tout Papote : appli, tablettes, site', prix: 'À l\'usage', limite: 'Coupe-circuit à 150 € par mois (notre code)', siBloque: 'Tout Papote s\'arrête', auto: true, lien: 'https://console.cloud.google.com/billing' },
  { id: 'cloudflare', paiement: 'gratuit', nom: 'Relais des appels vidéo', fournisseur: 'Cloudflare', sert: 'Appels vidéo quand le réseau est difficile', prix: 'Gratuit, puis 0,05 $ le Go', limite: '1 000 Go gratuits par mois', siBloque: 'Rien ne bloque si une carte est sur le compte', auto: true, lien: 'https://dash.cloudflare.com/' },
  { id: 'stripe', paiement: 'retenu', nom: 'Paiements', fournisseur: 'Stripe', sert: 'Abonnements, mise en service, prélèvements', prix: 'Environ 0,50 à 0,80 € par paiement', limite: 'Pas de quota', siBloque: '', auto: true, lien: 'https://dashboard.stripe.com/' },
  { id: 'sendcloud', paiement: 'usage', nom: 'Étiquettes des colis', fournisseur: 'Sendcloud', sert: 'Étiquettes d\'envoi et de retour', prix: 'Payé à l\'étiquette', limite: '', siBloque: 'Plus d\'étiquette automatique', auto: true, lien: 'https://app.sendcloud.com/' },
  { id: 'github', paiement: 'gratuit', nom: 'Dépôt du code', fournisseur: 'GitHub', sert: 'Code, essais et mises à jour des tablettes', prix: 'Gratuit (dépôt public)', limite: 'En privé : 2 000 minutes d\'essais par mois', siBloque: 'Les tablettes ne reçoivent plus leurs mises à jour', auto: true, lien: 'https://github.com/settings/billing' },
  { id: 'google-drive', paiement: 'gratuit', nom: 'Sauvegardes', fournisseur: 'Google Drive', sert: 'Copie de la base chaque semaine', prix: 'Gratuit', limite: '15 Go', siBloque: 'La copie s\'arrête si le Drive est plein', auto: true, lien: 'https://drive.google.com/' },
];
// Autres noms du vendeur sur ses factures, et mots du libellé qui départagent deux services du même vendeur (OVH).
const VENDEURS = { anthropic: ['Claude'], postmark: ['ActiveCampaign', 'Wildbit'], 'google-cloud': ['Firebase'] };
const INDICES = { 'ovh-domaine': /domaine|domain|mapapote\.fr/, 'ovh-sms': /\bsms\b/ };
const CHAMPS = ['nom', 'fournisseur', 'sert', 'prix', 'limite', 'siBloque', 'lien', 'note'];
const LONGUEURS = { nom: 80, fournisseur: 60, sert: 200, prix: 80, limite: 200, siBloque: 200, lien: 300, note: 1000 };

const texte = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const ms = (v) => (v == null ? null : typeof v === 'number' ? v : v.toMillis ? v.toMillis() : v._seconds != null ? v._seconds * 1000 : null);

// Champs reçus de l'admin, nettoyés. Échéance : millisecondes (midi le jour choisi) ou null pour « pas notée ».
function champsService(c) {
  const champs = {};
  for (const k of CHAMPS) if (k in c) champs[k] = texte(c[k], LONGUEURS[k]);
  if ('lien' in champs && champs.lien && !/^https:\/\//.test(champs.lien)) champs.lien = '';
  if ('paiement' in c && Object.hasOwn(PAIEMENTS, c.paiement)) champs.paiement = c.paiement;
  if ('auto' in c) champs.auto = c.auto === true;
  if ('echeance' in c) {
    const e = Number(c.echeance);
    champs.echeance = c.echeance == null || c.echeance === '' ? null : Number.isFinite(e) && e > 0 && e < 4102444800000 ? e : null;
  }
  return champs;
}

// Liste vue par l'admin : départ + fiches écrites (même id = fiche modifiée), sans les retirées, dans l'ordre de départ.
function fusionner(docs) {
  const ecrits = new Map(docs.map((d) => [d.id, d]));
  const liste = DEPART.map((s) => ({ ...s, echeance: null, note: '', ...(ecrits.get(s.id) || {}), id: s.id, depart: true }));
  for (const d of docs) if (!DEPART.some((s) => s.id === d.id)) liste.push({ echeance: null, note: '', auto: false, ...d });
  return liste.filter((s) => !s.retire).map((s) => ({ ...s, echeance: ms(s.echeance) }));
}

async function lire(db) {
  const [snap, credits] = await Promise.all([db.collection('services').get(),
    Promise.resolve().then(() => require('./credits').lire(db)).catch(() => ({}))]);
  // credit : ce qui reste des SMS et du crédit Claude (credits.js), jamais écrit dans la fiche.
  return fusionner(snap.docs.map((d) => ({ id: d.id, ...d.data() }))).map((s) => {
    const credit = credits[s.id];
    return credit ? { ...s, credit, ...(credit.auto != null ? { auto: credit.auto } : {}) } : s;
  });
}

// ---------- La dépense de chaque service (Tanguy, 24/12) ----------

const simple = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const colle = (v) => simple(v).replace(/[^a-z0-9]/g, '');
const estPayant = (s) => PAYANTS.includes(s.paiement || 'mois');
// Matériel : sa dépense est reliée à la tablette, à la carte SIM ou à l'accessoire, jamais à un service. Les comptes des
// magasins d'applis non plus (« Google » sur une facture Google Play n'est pas le serveur).
const CATEGORIES_MATERIEL = ['tablettes', 'sim', 'materiel', 'reparations', 'emballage', 'bureau', 'stores'];

// Même vendeur : l'un contient l'autre (« OVH » et « OVH SAS »), sans la parenthèse de « Google Cloud (Firebase) ».
function memeVendeur(s, vendeur) {
  const v = colle(vendeur);
  if (v.length < 3) return false;
  return [String(s.fournisseur || s.nom || '').replace(/\(.*?\)/g, ''), ...(VENDEURS[s.id] || [])].map(colle)
    .some((n) => n.length >= 3 && (v.includes(n) || n.includes(v)));
}

function libelleParleDe(s, libelle) {
  const l = simple(libelle);
  if (INDICES[s.id]) return INDICES[s.id].test(l);
  return simple(s.nom).split(/[^a-z0-9]+/).some((m) => m.length >= 4 && l.includes(m));
}

// Le service payé par une dépense (son id) ou null. Le choix fait à la main gagne ; sinon le vendeur ; deux services
// du même vendeur : le libellé départage, et dans le doute aucun lien (l'admin le choisit sur la dépense).
function serviceDe(depense, services) {
  if (depense.service === 'aucun') return null;
  if (depense.service && services.some((s) => s.id === depense.service)) return depense.service;
  if (CATEGORIES_MATERIEL.includes(depense.categorie)) return null;
  const possibles = services.filter((s) => estPayant(s) && memeVendeur(s, depense.fournisseur));
  if (possibles.length <= 1) return possibles.length ? possibles[0].id : null;
  const nommes = possibles.filter((s) => libelleParleDe(s, depense.libelle));
  return nommes.length === 1 ? nommes[0].id : null;
}

// Même jour, n mois plus tard (31 janvier + 1 mois = 28 février).
function plusMois(t, n) {
  const d = new Date(t);
  const jour = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  d.setUTCDate(Math.min(jour, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d.getTime();
}

// Où en est la dépense d'un service : null (rien à attendre), 'ok', 'avenir' (dans les 7 jours) ou 'manque'.
function etatDepense(s, depenses, maintenant = Date.now()) {
  if (!estPayant(s)) return null;
  const derniere = Math.max(0, ...depenses.map((d) => ms(d.date) || 0));
  const paiement = s.paiement || 'mois';
  let attendue;
  if (!derniere) attendue = Math.max(ms(s.creeLe) || DEPART_LE, ms(s.paiementLe) || 0);
  else if (paiement === 'mois') attendue = plusMois(derniere, 1);
  else if (paiement === 'an') attendue = plusMois(derniere, 12);
  else return 'ok';
  if (derniere && maintenant < attendue) return 'ok';
  return maintenant - attendue > DELAI_DEPENSE_JOURS * JOUR ? 'manque' : 'avenir';
}

// Pour l'admin et le récapitulatif : les services avec `etatDepense`, et l'id du service de chaque dépense (Map).
function relier(services, depenses, maintenant = Date.now()) {
  const liens = new Map(depenses.map((d) => [d.id, serviceDe(d, services)]));
  return {
    liens,
    services: services.map((s) => ({ ...s, etatDepense: etatDepense(s, depenses.filter((d) => liens.get(d.id) === s.id), maintenant) })),
  };
}

// Une seule ligne pour tous les services (même texte que l'admin, lignesServicesSansDepense), pour ne pas remplir « À faire ».
function ligneSansDepense(services) {
  const l = services.filter((s) => s.etatDepense === 'manque');
  if (!l.length) return null;
  return `${l.length} service${l.length > 1 ? 's' : ''} payant${l.length > 1 ? 's' : ''} sans dépense depuis plus de ${DELAI_DEPENSE_JOURS} jours : `
    + `${[...new Set(l.map((s) => String(s.fournisseur || s.nom).replace(/\s*\(.*?\)/g, '')))].join(', ')}. Envoyer la facture à factures@`;
}

const jourTexte = (t) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }).replace(/(^| )1 /, '$11er ');

// Lignes « À faire » : une par service dont l'échéance tombe dans 30 jours ou est passée, sauf renouvellement
// automatique (rien à faire pour Tanguy, règle du 08/12 : l'admin ne signale que ce sur quoi il agit).
function lignesAFaire(services, maintenant = Date.now()) {
  const lignes = [];
  for (const s of services) {
    const credit = s.credit && require('./credits').ligneAFaire(s.id, s.credit);
    if (credit) lignes.push(credit);
    const e = ms(s.echeance);
    if (!e || s.auto) continue;
    const jours = Math.ceil((e - maintenant) / JOUR);
    if (jours > PREVENIR_JOURS) continue;
    const nom = `${s.nom}${s.fournisseur ? ` (${s.fournisseur})` : ''}`;
    lignes.push(jours < 0 ? `${nom} : échéance passée le ${jourTexte(e)}, à renouveler`
      : jours === 0 ? `${nom} : à renouveler aujourd'hui`
        : `${nom} : à renouveler avant le ${jourTexte(e)} (dans ${jours} jour${jours > 1 ? 's' : ''})`);
  }
  return lignes;
}

module.exports = { DEPART, DEPART_LE, PREVENIR_JOURS, PAIEMENTS, DELAI_DEPENSE_JOURS, serviceDe, etatDepense, relier, ligneSansDepense, champsService, fusionner, lire, lignesAFaire };
