// Page « Services » de l'admin (Tanguy, 21/12) : chaque service payant ou limité dont Papote dépend (crédit Claude,
// domaine et SMS OVH, Postmark, Google Cloud…), avec son prix, sa limite et son échéance. Rien n'est lu chez les
// fournisseurs : Tanguy note l'échéance, l'admin la rappelle dans « À faire » avant qu'elle tombe.
//
// Base : services/{id}. La liste de départ (DEPART) est montrée tant qu'un service n'a pas été modifié ; une fiche
// modifiée est écrite sous le même id, une fiche retirée garde { retire: true } pour ne pas revenir.
// Les dépenses récurrentes peuvent pointer vers un service (champ `service` de la dépense = id d'ici).

const JOUR = 864e5;
// Jours avant l'échéance où la ligne « À faire » apparaît, quand le renouvellement n'est pas automatique.
const PREVENIR_JOURS = 30;

// Liste de départ, d'après « Les limites qui pourraient bloquer Papote » (21/12). Échéances à remplir par Tanguy.
const DEPART = [
  { id: 'ovh-domaine', nom: 'Nom de domaine mapapote.fr', fournisseur: 'OVH', sert: 'Site, appli, e-mails et connexion', prix: 'Environ 10 € par an', limite: 'Renouvelé chaque année', siBloque: 'Tout tombe : site, appli, e-mails, connexion', auto: false, lien: 'https://www.ovh.com/manager/' },
  { id: 'ovh-sms', nom: 'SMS des codes', fournisseur: 'OVH', sert: 'Code de vérification du numéro de portable', prix: 'Crédit payé d\'avance', limite: 'Crédit SMS', siBloque: 'Plus de code de vérification du numéro', auto: true, lien: 'https://www.ovh.com/manager/' },
  { id: 'ovh-mail', nom: 'Boîte contact@', fournisseur: 'OVH', sert: 'Messages des familles, factures des fournisseurs', prix: 'Avec le domaine', limite: 'Taille de la boîte limitée', siBloque: 'Les factures fournisseurs n\'arrivent plus', auto: true, lien: 'https://www.ovh.com/manager/' },
  { id: 'anthropic', nom: 'Crédit Claude', fournisseur: 'Anthropic', sert: 'Chat d\'aide, aide de l\'admin, lecture des factures', prix: 'Payé d\'avance', limite: '300 questions par jour au chat (notre code)', siBloque: 'Le chat dit « indisponible »', auto: true, lien: 'https://console.anthropic.com/settings/billing' },
  { id: 'postmark', nom: 'E-mails automatiques', fournisseur: 'Postmark', sert: 'Tous les e-mails envoyés par Papote', prix: '15 $ par mois', limite: '10 000 e-mails par mois, puis 1,80 $ les 1 000', siBloque: 'Rien ne bloque : le surplus est payé', auto: true, lien: 'https://account.postmarkapp.com/' },
  { id: 'google-cloud', nom: 'Serveur, base et photos', fournisseur: 'Google Cloud (Firebase)', sert: 'Tout Papote : appli, tablettes, site', prix: 'À l\'usage', limite: 'Coupe-circuit à 150 € par mois (notre code)', siBloque: 'Tout Papote s\'arrête', auto: true, lien: 'https://console.cloud.google.com/billing' },
  { id: 'cloudflare', nom: 'Relais des appels vidéo', fournisseur: 'Cloudflare', sert: 'Appels vidéo quand le réseau est difficile', prix: 'Gratuit, puis 0,05 $ le Go', limite: '1 000 Go gratuits par mois', siBloque: 'Rien ne bloque si une carte est sur le compte', auto: true, lien: 'https://dash.cloudflare.com/' },
  { id: 'stripe', nom: 'Paiements', fournisseur: 'Stripe', sert: 'Abonnements, mise en service, prélèvements', prix: 'Environ 0,50 à 0,80 € par paiement', limite: 'Pas de quota', siBloque: '', auto: true, lien: 'https://dashboard.stripe.com/' },
  { id: 'sendcloud', nom: 'Étiquettes des colis', fournisseur: 'Sendcloud', sert: 'Étiquettes d\'envoi et de retour', prix: 'Payé à l\'étiquette', limite: '', siBloque: 'Plus d\'étiquette automatique', auto: true, lien: 'https://app.sendcloud.com/' },
  { id: 'github', nom: 'Dépôt du code', fournisseur: 'GitHub', sert: 'Code, essais et mises à jour des tablettes', prix: 'Gratuit (dépôt public)', limite: 'En privé : 2 000 minutes d\'essais par mois', siBloque: 'Les tablettes ne reçoivent plus leurs mises à jour', auto: true, lien: 'https://github.com/settings/billing' },
  { id: 'google-drive', nom: 'Sauvegardes', fournisseur: 'Google Drive', sert: 'Copie de la base chaque semaine', prix: 'Gratuit', limite: '15 Go', siBloque: 'La copie s\'arrête si le Drive est plein', auto: true, lien: 'https://drive.google.com/' },
];
const CHAMPS = ['nom', 'fournisseur', 'sert', 'prix', 'limite', 'siBloque', 'lien', 'note'];
const LONGUEURS = { nom: 80, fournisseur: 60, sert: 200, prix: 80, limite: 200, siBloque: 200, lien: 300, note: 1000 };

const texte = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const ms = (v) => (v == null ? null : typeof v === 'number' ? v : v.toMillis ? v.toMillis() : v._seconds != null ? v._seconds * 1000 : null);

// Champs reçus de l'admin, nettoyés. Échéance : millisecondes (midi le jour choisi) ou null pour « pas notée ».
function champsService(c) {
  const champs = {};
  for (const k of CHAMPS) if (k in c) champs[k] = texte(c[k], LONGUEURS[k]);
  if ('lien' in champs && champs.lien && !/^https:\/\//.test(champs.lien)) champs.lien = '';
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
  const snap = await db.collection('services').get();
  return fusionner(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
}

const jourTexte = (t) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }).replace(/(^| )1 /, '$11er ');

// Lignes « À faire » : une par service dont l'échéance tombe dans 30 jours ou est passée, sauf renouvellement
// automatique (rien à faire pour Tanguy, règle du 08/12 : l'admin ne signale que ce sur quoi il agit).
function lignesAFaire(services, maintenant = Date.now()) {
  const lignes = [];
  for (const s of services) {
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

module.exports = { DEPART, PREVENIR_JOURS, champsService, fusionner, lire, lignesAFaire };
