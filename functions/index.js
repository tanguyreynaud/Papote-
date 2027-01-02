// Fonctions serveur de Papote : abonnements et paiements Stripe.
//
//   commander          GET  depuis le site vitrine : ouvre la page de paiement Stripe (si une tablette est disponible)
//   stockDisponible    GET  depuis le site vitrine : { disponible: true|false, ouvert: true|false } (stock.js)
//   couverture         GET  depuis le site vitrine : la 4G de la carte SIM passe-t-elle chez le proche ? (couverture.js)
//   creerPaiement      appel depuis l'appli famille : paiement pour une famille existante
//   portailClient      appel depuis l'appli famille : compte bancaire, factures
//   passerAuSepa       appel depuis l'appli famille : mandat SEPA à la place de la carte (encart doré de l'accueil)
//   payerALaPlace      appel depuis l'appli famille : un autre responsable met sa carte et devient le payeur (payeur.js)
//   facturesFamille    appel depuis l'appli famille : liste des factures, avec leur PDF
//   renvoyerTablette   appel depuis l'appli famille : QR code de retour de la tablette, créé à la demande
//   resilierAbonnement appel depuis l'appli famille : résilie à la fin du mois en cours, prélevé à l'arrêt
//   annulerResiliation appel depuis l'appli famille : garde l'abonnement
//   rattacherCommande  appel depuis l'appli famille : relie une commande du site à la famille
//                      (par l'e-mail du compte, ou par le code de commande XXXX-XXXX)
//   lienConnexion      appel depuis l'appli famille, sans compte : envoie le lien de connexion en français (connexion.js)
//   codeCommande       GET depuis merci.html : code de commande à noter après le paiement
//   stripeWebhook      Stripe prévient ici de chaque paiement ou changement d'abonnement
//   finDeGrace         chaque heure : suspend les familles dont le délai de grâce est dépassé
//   retracter          appel depuis l'appli famille : annule la commande (30 jours), remboursée au retour
//   finDeContrat       appel depuis l'appli famille : rétractation possible, retour attendu, remboursement
//   restitutions       chaque jour : rappel 7 jours avant, puis 200 € (abonnement.js) si le matériel n'est pas rendu à temps
//   tabletteRendue     appel depuis le tableau de bord admin : la tablette incluse est revenue
//   etiquetteRetour    appel depuis le tableau de bord admin : lien de l'étiquette de retour prépayée
//   nouvelleFamille    famille créée : sans commande, statut « aucun »
//   nouveauMembre      créateur d'une famille : rattache sa commande faite sur le site
//   tabletteEnvoyee    appel depuis le tableau de bord admin : colis parti, numéro de suivi Mondial Relay
//   commandeModifiee   commande modifiée : e-mail d'envoi, de retour, d'étiquette ; remboursement au retour
//   reserverTablette   appel depuis l'appli famille : le premier proche scanne la tablette (installation.js)
//   nommerFamille      appel depuis l'appli famille : « Comment l'appelez-vous ? » crée la famille (installation.js)
//   finirInstallation  appel depuis l'appli famille : fin de l'installation, invitations (installation.js)
//   annulerInstallation appel depuis l'appli famille : « Annuler l'installation » efface la famille (installation.js)
//   rappelsJumelage    chaque jour : rappel au client dont la tablette n'est pas jumelée (J+5, J+12)
//   coupeCircuit       relevé du budget Google Cloud : e-mails, mode économie au plafond (1 € par famille, 150 € mini), coupure totale
//                      seulement au double du plafond et sans réponse de Tanguy en 24 h (budget.js, economie.js)
//   jetonInstallation  appel depuis l'admin (Stock › Installer une tablette) : QR d'installation, 24 h (installation-qr.js)
//   inscrireTablette   appel depuis la tablette installée par QR, sans compte : stock et clé App Check (installation-qr.js)
//   gestionPoste       appel depuis l'admin : relier, lister, retirer un PC d'installation (postes.js)
//   gestionDemo        appel depuis l'admin : compte de démonstration d'Apple et de Google Play (compte-demo.js)
//   tabletteDemo       appli, ce seul compte : la tablette inventée de sa famille (compte-demo.js)
//   posteTablette      appel depuis un PC relié, sans compte : stock et clé App Check d'une tablette branchée (postes.js)
//   jetonAppCheck      POST depuis la tablette : jeton App Check contre sa clé d'installation (appcheck.js)
//   quota*             plafonds de stockage par famille appliqués par le serveur (quota.js)
//   compteurPhotos*    nombre de photos de la famille, pour « 3 / 27 » dans la visionneuse (compteur-photos.js)
//   badge*             badge « stockage » (familles, dépôt, responsable) sur le compte, lu par storage-eu.rules (badge-stockage.js)
//   menageEnvoiSupprime fichiers Storage d'un envoi supprimé, effacés par le serveur (menage-fichiers.js)
//   gestion*           page de gestion admin : stock, commandes, factures, comptabilité (gestion.js)
//   brevoWebhook       Brevo prévient ici d'un e-mail perdu (adresse fausse, boîte pleine, bloqué…) : courriels-perdus.js
//   declarationChat    POST depuis la bulle d'aide de l'appli (connectée) : casse, chargeur, vol, colis, panne, photos jointes (declaration.js)
//   gestionDeclarations appel depuis l'admin : liste des déclarations, photos, « traitée » (declaration.js)
//   iaAdmin            appel depuis l'admin (#aide) : assistant qui lit l'état réel (tablettes, colis, SIM, alertes, À faire) et le guide, sans rien faire (ia-admin.js)
//
// État écrit sur families/{fid}.abonnement (voir abonnement.js), avec rev + 1 pour que la
// tablette relise la famille. Commandes : commandes/{id de l'abonnement Stripe}.
// Clés Stripe dans Secret Manager (outils/stripe/installer-stripe.bat), jamais dans le dépôt.

const { onRequest, onCall, HttpsError } = require('firebase-functions/v2/https');
// Déclencheurs coupés pendant une restauration (base.js, sansRestauration).
const { onDocumentCreated, onDocumentUpdated, onDocumentWritten, onDocumentDeletedWithAuthContext } = require('./base').declencheurs;
const { setGlobalOptions, logger } = require('firebase-functions/v2');
const servicesExternes = require('./services-externes');
const { defineSecret, defineString } = require('firebase-functions/params');
const admin = require('firebase-admin');
const pauseImpaye = require('./pause-impaye');
const regles = require('./abonnement');
const statuts = require('./statuts');
const { avecHistorique } = require('./historique-admin');
const simInstallation = require('./sim-installation');
const livraison = require('./livraison');
const mail = require('./mail');
const sendcloud = require('./sendcloud');
const avis = require('./avis');
const casse = require('./casse');
const relances = require('./relances');

const base = require('./base');
const stock = require('./stock');
const couverture = require('./couverture');
const simHorsService = require('./sim-hors-service');
const push = require('./push');
const carteAttendue = require('./carte-attendue');
const contestations = require('./contestations');
const passerOfferte = require('./passer-offerte');
const hospitalisation = require('./hospitalisation');
const { responsablesActifs } = require('./responsables');

// Bucket Europe après la migration (BUCKET_STORAGE dans .env), sinon celui du projet.
admin.initializeApp(base.BUCKET_STORAGE ? { storageBucket: base.BUCKET_STORAGE } : undefined);
const db = base.db();
const droitsAdmin = require('./droits-admin'); // personnes de l'admin et leurs espaces (21/12)
const { FieldValue, FieldPath, Timestamp } = admin.firestore;

setGlobalOptions({ region: 'europe-west1', maxInstances: 5 });

// Chaque e-mail parti est compté (quota-courriels.js : plafond par jour seulement avec Brevo, alerte d'emballement sinon).
const quotaCourriels = require('./quota-courriels');
mail.surChaqueEnvoi((n) => quotaCourriels.compter(db, n, logger));
// Plafond par mois de l'envoyeur (Postmark gratuit : 100, MAIL_PLAFOND_MOIS) : Papote est prévenu à 70 % puis 90 %.
quotaCourriels.surSeuilDuMois((titre, detail) => envoyerMail(EMAIL_PAPOTE, mail.alerteAdmin({ titre, detail })));
// E-mails de confort (mail.js, CONFORT) retenus quand il reste moins de 100 envois dans la journée (audit 11/11, L1 et L8).
mail.surEnvoiDeConfort((a, contenu) => quotaCourriels.confortAutorise(db, { a, sujet: contenu && contenu.subject }, logger));
// E-mail important non parti (Brevo en panne ou qui refuse) : noté, un seul nouvel essai à la tâche horaire suivante,
// puis ligne « À faire » ; rejets signalés après coup par Brevo : brevoWebhook (audit des e-mails 11/11, point 2).
const courrielsPerdus = require('./courriels-perdus');
mail.surEchec((options, e) => courrielsPerdus.noterEchecEnvoi(db, options, e, logger));
// Un e-mail qui prévient Papote part aussi en notification sur le téléphone de l'admin (push-admin.js, 25/12).
mail.surReussite((options) => Promise.all([
  courrielsPerdus.envoiReussi(db, options.a, logger),
  require('./push-admin').apresMail(db, options, { emailPapote: EMAIL_PAPOTE, messagerie: () => admin.messaging(), logger })
    .catch((e) => logger.warn('Notification admin', e.message)),
]));

const STRIPE_SECRET = defineSecret('STRIPE_SECRET');
const STRIPE_WEBHOOK_SECRET = defineSecret('STRIPE_WEBHOOK_SECRET');
const SITE_VITRINE = defineString('SITE_VITRINE', { default: 'https://mapapote.fr' });
// Avant le lancement, le site affiche une liste d'attente (« Être prévenu ») au lieu de « Commander », quelle que soit
// la clé Stripe : il faut COMMANDES_OUVERTES=oui dans .env. Site public avant l'ouverture des ventes (28/12) : avant, la
// clé de test laissait n'importe quel visiteur remplir une fausse commande.
// Nos essais (clé de test, carte 4242) passent par commande.html?essai=<code connu de Papote seul>, jamais avec la clé réelle.
const COMMANDES_OUVERTES = defineString('COMMANDES_OUVERTES', { default: 'non' });
const commandesOuvertes = () => COMMANDES_OUVERTES.value() === 'oui';
const cleDeTest = () => STRIPE_SECRET.value().startsWith('sk_test_');
const ESSAI_EMPREINTE = defineString('ESSAI_EMPREINTE', { default: '' });
const faussesCommandes = require('./fausses-commandes');
const commandePermise = (req) => commandesOuvertes()
  || (cleDeTest() && Boolean(req.query) && faussesCommandes.essaiPermis(req.query.essai, ESSAI_EMPREINTE.value()));
const APPLI_FAMILLE = 'https://app.mapapote.fr/';
// Famille préparée dès la commande (famille-preparee.js) : créée au paiement, la tablette y entre seule.
// Tablette qui a internet mais ne trouve pas sa famille : Papote prévenu tout de suite, une fois (M0).
const { regles: reglesFamille } = require('./famille-preparee');
const famillePreparee = require('./famille-preparee').brancher({
  db, logger, prevenirPapote: (titre, commande, detail) => prevenirPapote(titre, commande ? { id: commande } : null, detail),
  reveiller: (code, jumelage) => require('./jumelage-push').prevenir(code, jumelage, { logger }),
});
// E-mails : MAIL_SMTP (« hote:port:utilisateur ») et MAIL_EXPEDITEUR dans .env, mot de passe en secret.
const MAIL_SMTP = defineString('MAIL_SMTP', { default: 'smtp.gmail.com:465:' });
const MAIL_EXPEDITEUR = defineString('MAIL_EXPEDITEUR', { default: '' });
const MAIL_MOT_DE_PASSE = defineSecret('MAIL_MOT_DE_PASSE');
const SENDCLOUD_API = defineSecret('SENDCLOUD_API');
// Clé partagée avec Brevo pour son webhook (courriels-perdus.js : réglage chez Brevo et dans Secret Manager).
const BREVO_WEBHOOK_SECRET = defineSecret('BREVO_WEBHOOK_SECRET');

function envoyerMail(a, contenu) {
  return mail.envoyer({
    smtp: MAIL_SMTP.value(), expediteur: MAIL_EXPEDITEUR.value(),
    motDePasse: MAIL_MOT_DE_PASSE.value(), a, contenu,
  });
}

let stripeClient;
function stripe() {
  if (!stripeClient) stripeClient = new (require('stripe'))(STRIPE_SECRET.value());
  return stripeClient;
}
// Ouverture d'une page de paiement, le client attend. Par défaut la librairie de Stripe patiente 80 s par essai, plus que la
// fonction (60 s) : Stripe muet, le client tombait sur une page d'erreur de Google, sans retour (01/01). Ici 12 s, deux
// essais, puis « Le paiement n'a pas pu s'ouvrir », commande encore remplie. Le deuxième essai n'ouvre jamais une 2e page.
const PRESSE = { timeout: 12_000, maxNetworkRetries: 1 };
// Stripe n'a pas répondu (coupure, panne, trop de demandes), à ne pas confondre avec un « non » (page déjà payée, inconnue).
const stripeMuet = (e) => !(e && e.statusCode >= 400 && e.statusCode < 500 && e.statusCode !== 429);

// ---------- Outils ----------

function versTimestamp(millis) {
  return millis == null ? null : Timestamp.fromMillis(millis);
}

function finDePeriodeMs(abo) {
  const fin = abo.current_period_end
    || (abo.items && abo.items.data[0] && abo.items.data[0].current_period_end);
  return fin ? fin * 1000 : null;
}

// reprise : abonnement repris sur une tablette restée chez le proche (C3) : pas de mise en service.
async function tarifs(formule, tablette, { reprise = false } = {}) {
  const cles = [regles.TARIFS[formule][tablette], ...(reprise ? [] : [regles.TARIF_MISE_EN_SERVICE])];
  const { data } = await stripe().prices.list({ lookup_keys: cles, active: true }, PRESSE);
  const parCle = Object.fromEntries(data.map((p) => [p.lookup_key, p.id]));
  for (const cle of cles) {
    if (!parCle[cle]) throw new Error(`Tarif Stripe introuvable : ${cle}`);
  }
  return cles.map((cle) => ({ price: parCle[cle], quantity: 1 }));
}

// Paiement du mois écoulé (Tanguy, 2026-10-21) : rien n'est prélevé tant que la tablette n'est pas arrivée
// (« trial » Stripe), ni pendant les 30 jours pour changer d'avis qui suivent la réception (debutApresReception),
// puis un prélèvement par mois ; le mois en cours est prélevé à l'arrêt (prelevementDernierMois).
// Chaque mois utilisé est donc payé une fois, à terme échu.
async function sessionPaiement({ formule, tablette, fid, email, client, relais, proche, accord, reservation, dejaInstallee, reprise, paie, demande }) {
  const metadata = { formule, tablette, ...(relais ? livraison.relaisVersMeta(relais) : {}), ...(proche ? couverture.procheVersMeta(proche) : {}) };
  if (dejaInstallee) metadata.dejaInstallee = '1';
  // Reprise après une résiliation, tablette encore chez le proche : pas de 60 €, rien à annuler (C3).
  if (reprise) metadata.reprise = '1';
  // Tablette mise de côté pendant le paiement (stock.js), libérée au paiement ou à l'expiration de la page.
  if (reservation && reservation.id) metadata.reservation = reservation.id;
  // Délai annoncé au client (stock.js) : stock, precommande ou long.
  if (reservation && reservation.delai) metadata.delai = reservation.delai;
  // Case « nouvelles de Papote par e-mail » cochée sur commande.html : reportée sur la commande.
  if (accord) metadata.accord = '1';
  // Qui paiera l'abonnement, dit sur le site (abonnement.js payeurAnnonce) : gardé sur la commande.
  if (paie) metadata.paie = paie;
  // Empreinte de la commande (cleCommande) : la même, retouchée juste après le paiement, n'est pas payée deux fois.
  if (demande) metadata.demande = demande;
  // Prix du matériel jamais rendu dans les conditions acceptées aujourd'hui (abonnement.js, BAREME) : gardés sur la commande.
  metadata.bareme = String(regles.BAREME);
  if (fid) metadata.fid = fid;
  // Plus d'essai gratuit affiché (Tanguy, 2026-10-27) : une date de premier prélèvement, estimée d'après le délai
  // annoncé puis recalée à l'envoi (debutApresReception), et une phrase sous le bouton qui dit la règle.
  const maintenant = Date.now();
  const premier = regles.premierPrelevementMs(metadata.delai, maintenant, { dejaInstallee: Boolean(dejaInstallee) });
  // Date voulue gardée sur l'abonnement : posée au paiement reçu si Stripe n'accepte pas d'aller si loin (ancrePaiement).
  metadata.premier = String(Math.ceil(premier / 1000));
  // Période d'essai Stripe jusqu'au premier prélèvement : la mise en service (prix unique) est payée tout de suite,
  // l'abonnement rien avant cette date. Avant (05/12) : billing_cycle_anchor + proration_behavior « none », que Stripe
  // refuse dès qu'un prix unique est dans la page (« Le paiement n'a pas pu s'ouvrir » sur toute commande du site).
  // Stripe exige au moins 48 h d'essai : 49 h au minimum. La page affiche au plus « 30 jours gratuits » (Tanguy, 05/12 :
  // « 36 jours ? » = 7 jours d'envoi estimés + 30) ; la date voulue (metadata.premier) est posée au paiement reçu
  // (premierPrelevementVoulu), puis recalée à la réception (debutApresReception) : rien n'est prélevé plus tôt.
  const subscriptionData = {
    metadata,
    trial_end: Math.ceil(Math.max(Math.min(premier, maintenant + 30 * 86400e3), maintenant + 49 * 3600e3) / 1000),
  };
  const regle = reprise
    ? 'Rien à régler aujourd\'hui. Premier prélèvement dans 30 jours, puis chaque mois pour le mois écoulé. Sans engagement.'
    : dejaInstallee
      ? 'Aujourd\'hui : la mise en service. Premier prélèvement de l\'abonnement dans 30 jours, puis chaque mois pour le mois écoulé. Sans engagement.'
      : 'Aujourd\'hui : la mise en service. L\'abonnement est compté à partir du premier allumage de la tablette : premier prélèvement 30 jours après, puis chaque mois pour le mois écoulé. Sans engagement.';
  const params = {
    mode: 'subscription',
    locale: 'fr',
    // Carte en premier, prélèvement SEPA ensuite (Tanguy, 2026-10-26 : la carte se tape en 20 secondes sur un
    // téléphone, l'IBAN rarement sous la main). Rien d'autre (Tanguy, 23/12/2026) : ni Link, ni Apple Pay ou Google
    // Pay, coupés dans le compte Stripe. Le bouton du téléphone de l'enfant prélèverait l'enfant, alors que le crédit
    // d'impôt demande en général que le proche paie lui-même. Link est coupé là-bas : le remettre ici seul ferait
    // refuser la page de paiement par Stripe.
    payment_method_types: ['card', 'sepa_debit'],
    // Case « Ajouter un code promotionnel » de la page Stripe (Tanguy, 23/12/2026, avant : pas de code promo depuis le
    // 26/10) : codes créés par Tanguy dans Stripe (amis, collabs, mamies de la famille). La carte reste demandée même
    // à 0 € (payment_method_collection ci-dessous) ; le dernier mois à l'arrêt tient compte du code (prelevementDernierMois).
    allow_promotion_codes: true,
    // Adresse postale complète, toujours (Tanguy, 29/12) : sans elle, ni lettre en cas d'impayé, ni attestation fiscale
    // (attestations.js). Gardée avec la commande (commandes/{id}.facturation), jamais écrasée par celle d'un autre payeur.
    billing_address_collection: 'required',
    phone_number_collection: { enabled: true },
    // Confirmation par la banque demandée pour toute carte qui le permet (30/12) : une carte volée ne passe pas, et la banque
    // porte d'habitude la contestation. En Europe c'est déjà la règle ; « any » préfère le parcours sans rien à taper.
    payment_method_options: { card: { request_three_d_secure: 'any' } },
    metadata,
    subscription_data: subscriptionData,
    // Les CGV sont acceptées ici, sur la page de paiement (Tanguy, 29/10/2026 : plus de bloc sous « À payer »).
    custom_text: { submit: { message: `${regle} En payant, vous acceptez les [conditions générales de vente](${SITE_VITRINE.value()}/cgv.html).` } },
    payment_method_collection: 'always',
    // Toujours en euros (07/12) : avec la « tarification adaptative » de Stripe, un visiteur hors zone euro payait en
    // dollars ; l'abonnement naissait en dollars et le prélèvement SEPA (euros seulement) devenait impossible
    // (vu par l'essai vrai Stripe lancé depuis GitHub, aux États-Unis). Papote ne vend qu'en France.
    adaptive_pricing: { enabled: false },
    success_url: fid ? `${APPLI_FAMILLE}?abonnement=ok&famille=${encodeURIComponent(fid)}`
      : `${SITE_VITRINE.value()}/merci.html?session={CHECKOUT_SESSION_ID}`,
    cancel_url: fid ? APPLI_FAMILLE : `${SITE_VITRINE.value()}/commande.html?formule=${formule}`,
  };
  // Commande du site : livrée au point relais choisi avant le paiement. Depuis l'appli : à l'adresse saisie.
  // Stripe refuse une page de moins de 30 minutes, comptées quand il reçoit la demande : serveur ou Stripe lent entre-temps,
  // et le paiement ne s'ouvrait pas (01/01). La tablette reste mise de côté 2 minutes de plus que la page (stock.js).
  if (reservation && reservation.expireA) params.expires_at = Math.max(reservation.expireA, Math.ceil(Date.now() / 1000) + 30 * 60 + 20);
  if (!relais && !dejaInstallee) params.shipping_address_collection = { allowed_countries: ['FR'] };
  // Plus de numéro de TVA sur la page de paiement (Tanguy, 2026-10-26) : un champ de moins, l'admin peut
  // compléter une facture à la main. Le téléphone reste demandé : il sert au suivi du colis et au doublon.
  if (client) {
    params.customer = client;
    params.customer_update = { name: 'auto', address: 'auto' };
  } else if (email) params.customer_email = email;
  try {
    // Dans le « try » : tarifs illisibles, la tablette mise de côté est rendue aussi (01/01).
    params.line_items = await tarifs(formule, tablette, { reprise });
    return await stripe().checkout.sessions.create(params, PRESSE);
  } catch (e) {
    if (reservation && reservation.id) await stock.liberer(db, reservation.id).catch(() => null);
    throw e;
  }
}

// Une commande résiliée de la famille attend encore le retour de sa tablette : elle est toujours chez le proche.
// Matériel non rendu déjà prélevé (« facturee ») : la tablette est toujours chez le proche aussi ; à la reprise, les
// 200 € sont remboursés (Tanguy, 12/11, A5 ; relierTabletteInstallee).
// Colis noté reçu (« Matériel reçu », recueLe) mais élément manquant pas payé (« echec ») : plus rien chez le proche, il
// reste une somme à régler (24/12 ; repriseRefusee).
const RETOUR_CHEZ_LE_PROCHE = ['attendue', 'echec', 'facturee'];
const chezLeProche = (r) => Boolean(r && RETOUR_CHEZ_LE_PROCHE.includes(r.statut) && !(r.statut === 'echec' && r.recueLe));
async function retoursAttendus(fid) {
  const { docs } = await db.collection('commandes').where('fid', '==', fid)
    .where('restitution.statut', 'in', RETOUR_CHEZ_LE_PROCHE).get();
  return docs.filter((d) => chezLeProche(d.get('restitution')));
}
const tabletteARendre = async (fid) => (await retoursAttendus(fid)).length > 0;

// Colis de retour de la commande : le QR code, le bon à imprimer, ou les deux (Tanguy, 29/12).
const colisDeRetour = (c) => ['retour', 'retourAutre'].map((k) => ((c.etiquettes || {})[k] || {}).colis).filter(Boolean);

// Un colis de retour de cette famille est-il déjà déposé chez Mondial Relay ? Sendcloud illisible : on refuse
// pour le moment (« réessayez »), plutôt que de faire payer une reprise d'une tablette peut-être en route.
async function colisRetourParti(fid) {
  const colis = (await retoursAttendus(fid)).flatMap((d) => colisDeRetour(d.data()));
  if (!colis.length) return false;
  const api = sendcloud.client(SENDCLOUD_API.value());
  for (const id of colis) {
    let statut;
    try {
      ({ statut } = await api.suivi(id));
    } catch (e) {
      logger.warn(`Suivi du colis de retour ${id} illisible`, e.message);
      throw new HttpsError('unavailable', 'Impossible de vérifier le retour de la tablette pour le moment : réessayez dans quelques minutes.');
    }
    if (!sendcloud.nonDepose(statut)) return true;
  }
  return false;
}

// Reprise depuis l'appli d'un abonnement fini (« resilie » ou « aucun », Tanguy 5/11), ou '' si rien ne s'y oppose :
//   - arrêté par Papote (famille, ou metadata de l'ancien abonnement Stripe) : « écrivez-nous » ;
//   - mois d'abonnement impayés (facture d'abonnement ouverte chez Stripe, dernier mois refusé par la banque) : à
//     régler d'abord, sinon la reprise les effacerait ; la facture se paie depuis « Abonnement et paiement » ;
//   - prélèvement contesté auprès de la banque : « écrivez-nous ».
//   - colis revenu avec un élément manquant pas payé : à régler d'abord, la tablette n'est plus chez le proche (24/12).
// Le matériel non rendu dont le prélèvement a échoué (restitution « echec », rien reçu) ne bloque PAS : à la reprise,
// la tablette reste chez le proche et son retour est annulé (relierTabletteInstallee), rien n'est prélevé.
const REPRISE_A_REGLER = 'Un paiement de votre ancien abonnement reste à régler : écrivez-nous pour reprendre Papote.';
const REPRISE_DETTE = 'Réglez d\'abord le paiement en retard : la facture à payer est dans « Abonnement et paiement ». Ensuite, vous pourrez reprendre Papote.';
async function repriseRefusee(fid, abonnement) {
  if (!abonnement || !['resilie', 'aucun'].includes(abonnement.statut)) return '';
  try {
    // Arrêt décidé par Papote : à voir avec Papote. Arrêt automatique pour impayé : la famille peut reprendre dès que tout
    // est payé (Tanguy, 31/12), les factures dues sont vérifiées plus bas. Un décès reste à voir avec Papote.
    const m = abonnement.stripeSubscriptionId ? (await stripe().subscriptions.retrieve(abonnement.stripeSubscriptionId)).metadata || {} : {};
    if ((abonnement.arretPar || m.arretPar) === 'papote' && (!(m.arretAuto || m.arretAutoAvant) || m.motif === 'deces')) return 'Papote a arrêté cet abonnement : écrivez-nous pour le reprendre.';
    const commandes = await db.collection('commandes').where('fid', '==', fid).get();
    if (commandes.docs.some((d) => contestations.ouvertes(d.data()).length)) {
      return 'Un paiement de votre ancien abonnement a été contesté : écrivez-nous pour reprendre Papote.';
    }
    // Dernier mois : sa facture chez Stripe fait foi (annulée par Papote : plus rien à régler).
    for (const d of commandes.docs) {
      const m = d.get('dernierMois') || {};
      if (!m.facture && m.statut === 'echec') return REPRISE_A_REGLER;
      if (!m.facture || !['echec', 'en-attente'].includes(m.statut)) continue;
      const f = await stripe().invoices.retrieve(m.facture);
      const pi = f.payment_intent && (typeof f.payment_intent === 'string' ? await stripe().paymentIntents.retrieve(f.payment_intent) : f.payment_intent);
      if (['open', 'uncollectible'].includes(f.status) && !(pi && pi.status === 'processing')) return REPRISE_DETTE;
    }
    if (commandes.docs.some((d) => d.get('restitution.statut') === 'echec' && d.get('restitution.recueLe'))) return REPRISE_A_REGLER;
    // Mois d'abonnement restés impayés (famille suspendue puis arrêtée) : factures de l'abonnement encore ouvertes.
    // Les factures à part (dernier mois en cours de prélèvement SEPA) sont jugées par dernierMois ci-dessus.
    if (abonnement.stripeCustomerId) {
      // « uncollectible » : notée perdue dans Stripe, mais toujours due.
      for (const status of ['open', 'uncollectible']) {
        const { data } = await stripe().invoices.list({ customer: abonnement.stripeCustomerId, status, limit: 20 });
        if (data.some((f) => f.subscription && f.amount_due > 0)) return REPRISE_DETTE;
      }
    }
  } catch (e) {
    logger.warn(`Famille ${fid} : reprise, Stripe illisible`, e.message);
    throw new HttpsError('unavailable', 'Impossible de vérifier votre ancien abonnement pour le moment : réessayez dans quelques minutes.');
  }
  return '';
}

// La famille a-t-elle déjà sa tablette (jumelage confirmé) ?
// Un jumelage confirmé ne suffit pas (audit du départ, 11/11) : une famille qui a rendu sa tablette gardait le
// sien et pouvait se réabonner « déjà installée », sans tablette. Il faut une tablette encore dans la famille.
async function tabletteInstallee(fid) {
  const jumelages = await db.collection('pairings').where('fid', '==', fid).get();
  if (!jumelages.docs.some((d) => d.get('status') === 'confirmed')) return false;
  const [tablettes, fam] = await Promise.all([db.collection(`families/${fid}/members`).where('role', '==', 'tablette').get(), db.doc(`families/${fid}`).get()]);
  // Tablette encore chez Papote, pas livrée : pas « déjà installée ». En réparation, elle reste la sienne.
  const { entreeDe } = require('./chez-papote');
  return tablettes.docs.some((d) => { const e = entreeDe(fam.data(), d.id, d.data()); return !e || e[1].motif !== 'preparation'; });
}

// La tablette du stock jumelée à cette famille (« jumelée sans commande ») prend la nouvelle commande,
// et l'alerte de l'admin n'a plus lieu d'être. Reprise (C3) : la tablette de l'ancienne commande résiliée passe
// sur la nouvelle, et le retour attendu de l'ancienne est annulé (plus de 200 € à prélever).
// 200 € déjà prélevés (« facturee ») : remboursés (Tanguy, 12/11, A5). Si la famille arrête de nouveau sans rendre la
// tablette, la nouvelle commande attend son retour et les 200 € redeviennent dus à J+30, comme toute résiliation.
async function relierTabletteInstallee(fid, commande, { reprise = false } = {}) {
  if (reprise) {
    for (const d of (await retoursAttendus(fid)).filter((x) => x.id !== commande)) {
      // Statut relu dans une transaction : un message Stripe rejoué ne note (et ne rembourse) qu'une fois.
      const preleve = await db.runTransaction(async (tx) => {
        const r = (await tx.get(d.ref)).get('restitution') || {};
        if (!chezLeProche(r)) return null;
        const aRendre = statuts.materielARendre(r, 'reprise');
        tx.update(d.ref, {
          'restitution.statut': 'annulee', 'restitution.motif': 'reprise', 'restitution.reprisePar': commande,
          'restitution.majLe': FieldValue.serverTimestamp(),
          ...(aRendre ? { 'restitution.rembourse': aRendre } : {}),
        });
        return aRendre;
      });
      if (preleve) await rembourserMaterielRepris(d.ref);
    }
  }
  // Famille offerte qui passe payante en gardant sa tablette (l'admin a noté « pas récupérée » en arrêtant l'offert,
  // gestionFamilleOfferte) : la tablette n'est plus à récupérer, elle sert le nouvel abonnement. Sans cela, l'admin
  // gardait « matériel à récupérer » sur la commande offerte, et la commande payée n'avait aucune tablette.
  const offertes = (await db.collection('commandes').where('fid', '==', fid)
    .where('restitution.statut', '==', 'a-recuperer').get()).docs.filter((d) => d.get('offerte') && d.id !== commande);
  for (const d of offertes) {
    await d.ref.update({
      'restitution.statut': 'annulee', 'restitution.motif': 'abonnement payant', 'restitution.reprisePar': commande,
      'restitution.majLe': FieldValue.serverTimestamp(),
    });
  }
  const gardees = offertes.map((d) => d.id);
  const fiches = await db.collection('stock').where('fid', '==', fid).get();
  await Promise.all(fiches.docs.filter((d) => reprise || !d.get('commande') || gardees.includes(d.get('commande')))
    .map((d) => d.ref.update({
      commande, etat: 'chez-client',
      ...(d.get('alerteJumelage') === 'jumelée sans commande' ? { alerteJumelage: null } : {}),
    })));
}

// Une tablette du stock mise de côté pour ce paiement, ou null s'il n'y en a plus.
// En clé Stripe de test, une commande d'essai passe même sans stock, sans rien réserver.
async function reserverTablette(qui = {}) {
  const resa = await stock.reserver(db, qui);
  if (resa || !STRIPE_SECRET.value().startsWith('sk_test_')) return resa;
  logger.info("Stock à 0 : commande d'essai acceptée (clé Stripe de test).");
  return { id: null, expireA: null };
}

// Le site dit « complet » alors que des tablettes attendent des paiements qui ne viennent pas (stock.js) : Papote est
// prévenu, au plus une fois toutes les 6 heures.
async function prevenirTablettesRetenues(maintenant = Date.now()) {
  const n = await stock.retenuesSansPaiement(db, maintenant);
  if (!n) return;
  if (await faussesCommandes.uneFoisPar(db, 'tablettesRetenues', 6 * 3600e3, maintenant)) await envoyerMail(EMAIL_PAPOTE, mail.tablettesRetenues({ n }));
}

// Remboursement du matériel non rendu prélevé, après une reprise de l'abonnement (A5) ou un retour arrivé après le
// prélèvement (A6, tabletteRendue). Une clé d'idempotence par paiement : jamais deux remboursements, même rejoué
// (message Stripe en double, tâche du matin). Refusé par Stripe : reste « a-faire », la tâche du matin réessaie.
async function rembourserMaterielRepris(ref) {
  const r = (await ref.get()).get('restitution') || {};
  const a = r.rembourse || {};
  if (a.statut !== 'a-faire' || !(a.paiement || a.chercher)) return null;
  try {
    // Prélèvement tenté sans résultat noté, ou refusé puis relancé dans Stripe : on regarde d'abord s'il est passé.
    if (!a.paiement) {
      const passe = await gestion.paiementDejaPasse(ref.id, ref.id, 'restitution');
      if (!passe) {
        await ref.update({ 'restitution.rembourse': FieldValue.delete() });
        return 0;
      }
      a.paiement = passe.id;
      delete a.chercher;
      await ref.update({ 'restitution.rembourse': a });
    }
    // Prélèvement SEPA encore à la banque : pas remboursable, nouvel essai demain. Refusé : il n'y a rien à rendre.
    const { status } = await stripe().paymentIntents.retrieve(a.paiement);
    if (status === 'processing') return null;
    if (['requires_payment_method', 'canceled'].includes(status)) {
      await ref.update({ 'restitution.rembourse': FieldValue.delete(), ...(r.paiement === a.paiement ? { 'restitution.paiement': FieldValue.delete() } : {}) });
      return 0;
    }
    const remb = await stripe().refunds.create({
      payment_intent: a.paiement, reason: 'requested_by_customer', metadata: { commande: ref.id, motif: a.motif || 'reprise' },
    }, { idempotencyKey: `restitution-remboursee-${a.paiement}` });
    await ref.update({ 'restitution.rembourse': { ...a, statut: 'fait', montant: remb.amount, remboursement: remb.id, le: Timestamp.now() } });
    logger.info(`Commande ${ref.id} : matériel prélevé remboursé (${mail.euros(remb.amount)}), ${a.motif || 'reprise'}.`);
    return remb.amount;
  } catch (e) {
    // Déjà remboursé chez Stripe (à la main) : noté, plus rien à faire.
    if (/already been refunded/i.test(e.message || '')) {
      await ref.update({ 'restitution.rembourse': { ...a, statut: 'fait', deja: true, le: Timestamp.now() } });
      return 0;
    }
    // Repris par la banque du client (contesté) : il a déjà l'argent, plus rien à rendre.
    if (gestion.repriseParLaBanque(e)) {
      await ref.update({ 'restitution.rembourse': { ...a, statut: 'fait', montant: 0, conteste: true, le: Timestamp.now() } });
      return 0;
    }
    await ref.update({ 'restitution.rembourse.erreur': e.message, 'restitution.rembourse.essaiLe': Timestamp.now() });
    logger.warn(`Commande ${ref.id} : remboursement du matériel prélevé refusé (${e.message}), nouvel essai demain.`);
    return null;
  }
}
// Tâche du matin : remboursements du matériel restés à faire (Stripe injoignable au moment de la reprise).
async function remboursementsMaterielAFaire() {
  const aFaire = await db.collection('commandes').where('restitution.rembourse.statut', '==', 'a-faire').get();
  for (const d of aFaire.docs) await rembourserMaterielRepris(d.ref);
}

// Réglages du portail client créés par outils/stripe/installer-stripe.js (metadata papote=1).
let portail;
async function configurationPortail() {
  if (!portail) {
    const { data } = await stripe().billingPortal.configurations.list({ active: true, limit: 20 });
    const conf = data.find((c) => c.metadata && c.metadata.papote === '1');
    portail = conf ? conf.id : undefined;
  }
  return portail;
}

// Membre actif de la famille (fiche présente, pas en attente) : même règle que isMember() des règles Firestore.
async function membreActif(fid, uid) {
  const membre = await db.doc(`families/${fid}/members/${uid}`).get();
  return membre.exists && (membre.get('status') || 'active') !== 'pending';
}

// Responsable de la famille : créateur ou désigné dans admins, et toujours membre (un ancien responsable
// parti de la famille peut rester dans admins : il ne doit plus toucher à l'abonnement). Tout responsable gère
// l'abonnement, qu'il paie ou non (regles.peutGererAbonnement) ; un simple proche, non.
async function familleDuResponsable(fid, uid) {
  if (typeof fid !== 'string' || !fid) throw new HttpsError('invalid-argument', 'Famille manquante.');
  const snap = await db.doc(`families/${fid}`).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Famille introuvable.');
  const fam = snap.data();
  const membre = await db.doc(`families/${fid}/members/${uid}`).get();
  if (!regles.peutGererAbonnement(fam, uid, membre.exists ? membre.data() : null)) {
    throw new HttpsError('permission-denied', 'Réservé aux responsables de la famille.');
  }
  return fam;
}

// Le responsable qui fait le geste dans l'appli (copie des e-mails d'arrêt et de reprise), ou null pour l'admin.
async function auteurDuGeste(fid, request) {
  if (request.auth.token.admin === true) return null;
  const { uid, email } = compteVerifie(request);
  const membre = await db.doc(`families/${fid}/members/${uid}`).get();
  return { email, prenom: (membre.exists && membre.get('name')) || null };
}

// Invitation d'un proche par e-mail depuis l'appli famille : un vrai e-mail part, avec le lien du code
// famille. Réservé aux responsables de la famille, comme le bouton de l'appli et l'invitation elle-même dans les
// règles (« seuls les responsables invitent » ; avant le 04/12, un simple proche pouvait appeler cette fonction
// à la main et faire partir l'e-mail). 20 envois par jour et par famille (limites/invitations-{fid}).
const INVITATIONS_PAR_JOUR = 20;
exports.inviterParEmail = onCall({ secrets: [MAIL_MOT_DE_PASSE], maxInstances: 2 }, async (request) => {
  const { uid } = compteVerifie(request);
  const { fid } = request.data || {};
  const email = emailValide(request.data && request.data.email);
  if (typeof fid !== 'string' || !fid) throw new HttpsError('invalid-argument', 'Famille manquante.');
  if (!email) throw new HttpsError('invalid-argument', 'Adresse e-mail invalide.');
  const [famille, membre] = await Promise.all([
    db.doc(`families/${fid}`).get(), db.doc(`families/${fid}/members/${uid}`).get(),
  ]);
  if (!famille.exists) throw new HttpsError('not-found', 'Famille introuvable.');
  const fam = famille.data();
  // Responsable encore membre actif (un ancien responsable parti de la famille n'invite plus).
  if (!regles.peutGererAbonnement(fam, uid, membre.exists ? membre.data() : null)) {
    throw new HttpsError('permission-denied', 'Réservé aux responsables de la famille.');
  }
  if (!fam.code) throw new HttpsError('failed-precondition', 'Cette famille n\'a pas de code.');
  // Abonnement arrêté (3e passe « états de transition », 10/12) : l'appli grise déjà « Inviter » ; un vieil onglet ne
  // doit pas envoyer une invitation « pour envoyer des photos et l'appeler en vidéo » qui ne mène plus à rien.
  if (fam.abonnement && fam.abonnement.statut === 'resilie') {
    throw new HttpsError('failed-precondition', 'L\'abonnement Papote est arrêté : il n\'est plus possible d\'inviter un proche.');
  }
  const jour = new Date(Date.now()).toISOString().slice(0, 10);
  // Deux plafonds : par famille, et par compte (créer des familles à la chaîne ne permet pas d'envoyer
  // des e-mails Papote sans limite).
  const limites = [db.doc(`limites/invitations-${fid}`), db.doc(`limites/invitations-compte-${uid}`)];
  await db.runTransaction(async (tx) => {
    const snaps = await Promise.all(limites.map((l) => tx.get(l)));
    const nombres = snaps.map((s) => (s.exists && s.get('jour') === jour ? s.get('n') : 0));
    if (nombres.some((n) => n >= INVITATIONS_PAR_JOUR)) {
      throw new HttpsError('resource-exhausted', 'Trop d\'invitations aujourd\'hui. Réessayez demain.');
    }
    limites.forEach((l, i) => tx.set(l, { jour, n: nombres[i] + 1 }));
  });
  // Qui invite : s'il est retiré de la famille, ses invitations pas encore acceptées partent avec lui (retrait-proche.js).
  await db.doc(`families/${fid}/invitations/${email}`).update({ par: uid }).catch((e) => logger.warn('Invitation : auteur non noté', e.message));
  // Compte de démonstration des magasins, partagé avec des inconnus : l'invitation se voit dans l'appli, aucun e-mail ne part.
  if (fid === compteDemo.FID) return { ok: true };
  // Cette personne attend déjà à la porte (venue par le code famille) : l'inviter, c'est l'accepter. Elle entre, et reçoit
  // l'e-mail « acceptée » (membreAccepte) au lieu de l'invitation. Avant (31/12), sa demande restait en attente :
  // l'invitation ne sert pas à qui a déjà une fiche, son bouton la ramenait sur « Il n'y a plus qu'à patienter ».
  if (await accepterEnInvitant(famille.ref, email)) return { ok: true, acceptee: true };
  const code = String(fam.code).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const lien = `${APPLI_FAMILLE}?code=${code.length === 8 ? regles.afficherCode(code) : code}`
    + (require('./nom-famille').nomDonne(fam) ? `&pour=${encodeURIComponent(fam.name)}` : '')
    // Prénom de celui qui invite : la page de connexion dit « Julie vous invite dans la famille de Mamie » (03/12).
    + (membre.exists && membre.get('name') ? `&de=${encodeURIComponent(String(membre.get('name')).slice(0, 30))}` : '')
    // L'adresse invitée voyage dans le lien : l'appli la remplit toute seule à la connexion (Tanguy, 29/11).
    + `&email=${encodeURIComponent(email)}`;
  // Le bouton de l'e-mail connecte directement (Tanguy, 03/12) : plus de 2e e-mail à attendre ni d'adresse à retaper.
  // C'est un lien de connexion à usage unique et de courte durée, qui revient sur le lien d'invitation ; trop vieux ou
  // déjà utilisé, l'appli montre la connexion habituelle, l'adresse déjà remplie. Fabrication impossible : l'invitation
  // part quand même, avec le lien simple d'avant.
  let direct = null;
  try {
    direct = await require('./connexion').lienEnvoye({ db, auth: admin.auth(), logger }, email, `${lien}&lien=1`);
  } catch (e) {
    logger.warn('Invitation : lien de connexion directe impossible, lien simple envoyé', e.message);
  }
  await envoyerMail(email, mail.invitation({
    prenom: (membre.exists && membre.get('name')) || null, tablette: require('./nom-famille').nomDonne(fam), lien: direct || lien, email, direct: Boolean(direct),
    deces: Boolean(fam.fin && fam.fin.etat === 'deces'),
  }));
  return { ok: true };
});

// Demande en attente à cette adresse (forcément celle de son compte, vérifiée : firestore.rules) : acceptée, et
// l'invitation, devenue inutile, est effacée. Même limite que l'acceptation dans l'appli (30 proches). → true si acceptée.
async function accepterEnInvitant(famRef, email) {
  const attente = (await famRef.collection('members').where('email', '==', email).get()).docs
    .filter((d) => d.get('role') === 'famille' && d.get('status') === 'pending');
  if (!attente.length) return false;
  return db.runTransaction(async (tx) => {
    const fam = await tx.get(famRef);
    const fiche = await tx.get(attente[0].ref);
    if (!fam.exists || !fiche.exists || fiche.get('status') !== 'pending' || (fam.get('nbProches') || 0) >= 30) return false;
    tx.update(fiche.ref, { status: 'active' });
    tx.delete(famRef.collection('invitations').doc(email));
    return true;
  });
}

// Lien de connexion de l'appli famille, envoyé par Papote en français (connexion.js) au lieu de l'e-mail anglais de
// Firebase. Envoi direct (mail.expedier) : compté pour le quota Brevo, mais jamais gardé pour un nouvel essai une
// heure plus tard (courriels-perdus.js) : un lien de connexion qui arrive en retard ne sert plus, et il ne doit pas
// dormir dans la base. L'appli dit tout de suite que l'e-mail n'est pas parti, la personne réessaie.
exports.lienConnexion = onCall({ secrets: [MAIL_MOT_DE_PASSE], maxInstances: 2 }, require('./connexion').creer({
  db, auth: {
    generateSignInWithEmailLink: (email, reglages) => admin.auth().generateSignInWithEmailLink(email, reglages),
    createCustomToken: (uid) => admin.auth().createCustomToken(uid), // sa présence permet l'e-mail à code (iPhone)
    getUserByEmail: (e) => admin.auth().getUserByEmail(e), updateUser: (uid, c) => admin.auth().updateUser(uid, c),
    revokeRefreshTokens: (uid) => admin.auth().revokeRefreshTokens(uid),
  },
  envoyerMail: (a, contenu) => mail.expedier({
    smtp: MAIL_SMTP.value(), expediteur: MAIL_EXPEDITEUR.value(), motDePasse: MAIL_MOT_DE_PASSE.value(), a, contenu,
  }),
  mail, logger,
  // Réserve des e-mails urgents entamée (200 partis aujourd'hui, ou les 30 derniers pour cent du mois quand l'envoyeur
  // est plafonné par mois) : le lien passe par Firebase, pas par notre quota (quota-courriels.js, reserveEntamee).
  reserveEntamee: () => require('./quota-courriels').reserveEntamee(db),
}));

// Numéro de portable d'un proche vérifié par un code SMS envoyé par OVH, expéditeur « Papote » (code-telephone.js,
// Tanguy 17/12). Clés : `firebase functions:secrets:set OVH_SMS --project papote-famille`, valeur
// {"ak":"…","as":"…","ck":"…","compte":"sms-…"}. Sur les émulateurs (essais), aucun SMS ne part : il est rangé dans
// smsSimules/ pour le banc.
const OVH_SMS = defineSecret('OVH_SMS');
const envoyerSms = (t, texte) => (process.env.FIRESTORE_EMULATOR_HOST
  ? db.collection('smsSimules').add({ tel: t, texte, le: FieldValue.serverTimestamp() })
  : require('./code-telephone').envoyeurOvh(OVH_SMS.value())(t, texte));
// MAIL_MOT_DE_PASSE : sans lui, l'alerte « les SMS ne partent plus » ratait et n'arrivait qu'à la tâche horaire suivante (29/12).
exports.demanderCodeTelephone = onCall({ maxInstances: 2, secrets: [OVH_SMS, MAIL_MOT_DE_PASSE] }, async (request) => {
  const { uid, email } = compteVerifie(request);
  const { fid, tel, entree, code } = request.data || {};
  return require('./code-telephone').demander({ db, uid, email, fid, codeFamille: code, tel, envoyerSms, entree: entree === true,
    // Plafond du jour = 500 SMS, ou 3 fois le nombre de familles si c'est plus ; Papote prévenu par e-mail à 80 % et au plafond.
    compterFamilles: async () => (await db.collection('families').count().get()).data().count,
    alerter: (titre, detail) => {
      logger.error(`${titre}. ${detail}`);
      return envoyerMail(EMAIL_PAPOTE, mail.alerteAdmin({ titre, detail })).catch((e) => logger.error('Alerte codes SMS non envoyée', e.message));
    } });
});
exports.verifierCodeTelephone = onCall({ maxInstances: 2 }, async (request) => {
  const { uid } = compteVerifie(request);
  const { fid, code } = request.data || {};
  return require('./code-telephone').verifier({ db, uid, fid, code });
});

// Code à 6 chiffres reçu par e-mail, tapé dans l'appli installée sur l'écran d'accueil d'un iPhone (connexion.js).
exports.connexionParCode = onCall({ maxInstances: 2 }, require('./connexion').creerParCode({
  db, logger, auth: {
    getUserByEmail: (e) => admin.auth().getUserByEmail(e), createUser: (c) => admin.auth().createUser(c),
    getUser: (uid) => admin.auth().getUser(uid), updateUser: (uid, c) => admin.auth().updateUser(uid, c), createCustomToken: (uid) => admin.auth().createCustomToken(uid),
    revokeRefreshTokens: (uid) => admin.auth().revokeRefreshTokens(uid),
    setCustomUserClaims: (uid, c) => admin.auth().setCustomUserClaims(uid, c),
  },
}));

// Page « Merci » du site : celui qui vient de payer entre dans l'appli sans se connecter (connexion.js, billet).
exports.connexionParBillet = onCall({ maxInstances: 2 }, (request) => require('./connexion').creerParBillet({ db, logger, auth: admin.auth() })(request));
// Compte ouvert par ce billet dont la boîte e-mail vient d'être prouvée (lien d'un e-mail, Google) : connexion neuve.
exports.boiteProuvee = onCall({ maxInstances: 2 }, (request) => require('./connexion').creerBoiteProuvee({ db, logger, auth: admin.auth() })(request));

// « Supprimer mon compte » dans l'appli (exigé par Apple et Google Play, décision de Tanguy du 05/12) : le proche quitte
// toutes ses familles, son compte est effacé, ses envois restent dans l'album, ou partent aussi s'il le demande
// ({ effacerEnvois: true }, règle d'Apple). Refusé s'il paie un abonnement en cours :
// l'appli affiche alors le texte de « refus » (suppression-compte.js). Une seule fois par toucher : maxInstances bas.
// Compte vérifié seulement (e-mail ou Google) : jamais le compte sans adresse d'une tablette.
exports.supprimerMonCompte = onCall({ maxInstances: 2, timeoutSeconds: 300 }, async (request) => {
  const { uid, email } = compteVerifie(request);
  return require('./suppression-compte').supprimer({
    db, auth: { deleteUser: (u) => admin.auth().deleteUser(u) }, uid, email, logger,
    effacerEnvois: request.data?.effacerEnvois === true,
  });
});

// Résiliation et annulation : les responsables de la famille, ou l'administrateur de Papote (badge admin, fiche relue :
// le badge d'une personne retirée vit encore une heure).
async function familleGeree(fid, request) {
  const { uid } = compteVerifie(request);
  if (request.auth.token.admin === true) {
    droitsAdmin.exigerDroit(request, 'familleAdmin', HttpsError);
    await verifierFiche(request, 'familleAdmin');
    if (typeof fid !== 'string' || !fid) throw new HttpsError('invalid-argument', 'Famille manquante.');
    const snap = await db.doc(`families/${fid}`).get();
    if (!snap.exists) throw new HttpsError('not-found', 'Famille introuvable.');
    return snap.data();
  }
  return familleDuResponsable(fid, uid);
}

function compteVerifie(request) {
  const token = request.auth && request.auth.token;
  if (!token || !token.email || !token.email_verified
    || (token.firebase && token.firebase.sign_in_provider === 'anonymous')) {
    throw new HttpsError('unauthenticated', 'Connectez-vous avec Google ou votre e-mail.');
  }
  return { uid: request.auth.uid, email: token.email.toLowerCase() };
}

// Retard réglé avant la date de l'arrêt automatique pour impayé (Tanguy, 29/12 : « s'il continue à payer on va pas le faire
// arrêter ») : l'arrêt est annulé, l'abonnement continue, le client l'apprend par e-mail et peut arrêter quand même.
// Seulement l'arrêt automatique (metadata.arretAuto) : pas celui demandé par le client ou par Tanguy, ni après un décès, ni si la tablette est
// déjà en retour, ni s'il reste une facture à payer. → l'abonnement à jour.
async function continuerSiRegle(abo, commande, fid) {
  const m = abo.metadata || {};
  if (!m.arretAuto || m.arretPar !== 'papote' || m.motif === 'deces' || !abo.cancel_at || abo.status !== 'active' || !commande.exists) return abo;
  const c = commande.data();
  if (c.motif === 'deces' || c.retractation || (c.restitution && c.restitution.statut !== 'annulee')) return abo;
  if ((await require('./dette').facturesOuvertes(stripe(), abo.id)).length) return abo;
  const prevuLe = abo.cancel_at;
  const suite = await stripe().subscriptions.update(abo.id, {
    // regleAvant : l'e-mail d'arrêt promettait « Aucun nouveau mois ne sera prélevé ». S'il arrête quand même avant cette
    // date, la promesse tient (arreterAbonnement).
    cancel_at: '', metadata: { ...m, arretPar: '', arretImpaye: '', arretAuto: '', regleAvant: String(prevuLe) },
  });
  if (await premiereDemande(abo.id, `retard-regle-${prevuLe}`)) {
    logger.info(`Commande ${abo.id} : retard réglé, arrêt automatique annulé.`);
    const fam = (await db.doc(`families/${fid}`).get()).data() || {};
    // Mois dus annulés sans paiement (hospitalisation) : pas de « Merci, votre retard est réglé ».
    const dues = (c.dette && c.dette.factures) || [];
    const lues = await Promise.all(dues.map((f) => stripe().invoices.retrieve(f).catch(() => null)));
    const annule = dues.length > 0 && !lues.some((f) => !f || f.status === 'paid');
    await mailArret(abo.id, fam, (infos) => mail.retardRegle({ ...infos, annule, avant: prevuLe * 1000, lien: `${APPLI_FAMILLE}?abonnement=arreter` }));
  }
  return suite;
}
// Arrêter avant la date qui était prévue pour l'impayé, retard réglé : aucun mois de plus.
const sansNouveauMois = (abo, maintenant) => Number((abo.metadata || {}).regleAvant || 0) * 1000 > maintenant;

// Arrêt automatique pour impayé encore à venir : régler avant la date fait continuer l'abonnement (appli, rappels de dette).
const arretAnnulable = (abo) => Boolean(abo.cancel_at && abo.metadata.arretAuto && abo.metadata.arretPar === 'papote' && abo.metadata.motif !== 'deces');

// Applique l'abonnement Stripe à la famille. Relit toujours l'abonnement chez Stripe,
// pour ne jamais appliquer un événement ancien arrivé en retard.
async function appliquer(fid, abonnementId) {
  const commande = await db.doc(`commandes/${abonnementId}`).get();
  // Commande payée devenue offerte (passer-offerte.js) : la famille l'est déjà, l'abonnement arrêté ne change plus rien.
  if (commande.exists && commande.get('offerte') && abonnementId.startsWith('sub_')) return undefined;
  if (commande.exists && commande.get('offerte')) return appliquerOfferte(fid, commande);
  const abo = await continuerSiRegle(await stripe().subscriptions.retrieve(abonnementId), commande, fid);
  if (commande.exists && passerOfferte.marque(abo)) {
    return passerOfferte.ecrire({ db, fid, commandeId: abonnementId, qui: 'service offert' });
  }
  const ref = db.doc(`families/${fid}`);
  // Abonnement déjà en place pour cette famille : son état chez Stripe dit s'il peut céder la place.
  const avant = (await ref.get()).get('abonnement');
  const autreId = avant && avant.stripeSubscriptionId && avant.stripeSubscriptionId !== abo.id ? avant.stripeSubscriptionId : null;
  const autreStatut = autreId ? ((await passerOfferte.lire(stripe(), autreId)) || {}).status || null : null;
  // Délai de grâce passé, mais tout le retard est déjà en prélèvement à la banque : la pause attend sa réponse (finDeGrace).
  const attendBanque = ['past_due', 'unpaid'].includes(abo.status) && avant && avant.stripeSubscriptionId === abo.id
    && regles.graceDepassee(avant, Date.now()) && await retardEnRoute(abo.id);
  const changement = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return null;
    const actuel = snap.data().abonnement;
    if (!regles.peutModifier(actuel)) {
      logger.info(`Famille ${fid} offerte : abonnement ${abonnementId} ignoré.`);
      return null;
    }
    if (actuel && actuel.stripeSubscriptionId === autreId && regles.garderAbonnementActuel(actuel, abo.id, autreStatut)) {
      return { garde: autreId };
    }
    const { statut: calcule, graceJusqua } = regles.statutDepuisStripe(abo.status, actuel, Date.now());
    const statut = calcule === 'suspendu' && attendBanque && actuel && actuel.statut === 'impaye' ? 'impaye' : calcule;
    // Date de suspension gardée (C2 : « suspendue depuis N jours » dans À faire), tant que ça dure.
    const suspenduLe = statut === 'suspendu'
      ? ((actuel && actuel.statut === 'suspendu' && actuel.suspenduLe) || Timestamp.fromMillis(Date.now())) : null;
    tx.update(ref, {
      abonnement: {
        statut,
        suspenduLe,
        formule: abo.metadata.formule || null,
        tablette: abo.metadata.tablette || null,
        graceJusqua: versTimestamp(graceJusqua),
        finPeriode: versTimestamp(finDePeriodeMs(abo)),
        essaiJusqua: versTimestamp(regles.premierPrelevementDe(abo, Date.now())),
        resiliationLe: versTimestamp(abo.cancel_at ? abo.cancel_at * 1000
          : (abo.cancel_at_period_end ? finDePeriodeMs(abo) : null)),
        arretPar: abo.cancel_at || abo.cancel_at_period_end ? (abo.metadata.arretPar || 'client') : null,
        // Arrêt automatique pour impayé : l'appli dit que régler avant la date fait continuer l'abonnement.
        arretImpaye: arretAnnulable(abo) || null,
        // Retard réglé après l'annonce de l'arrêt : jusqu'à cette date, arrêter ne coûte aucun mois (l'appli le dit).
        regleAvant: versTimestamp(sansNouveauMois(abo, Date.now()) ? Number(abo.metadata.regleAvant) * 1000 : null),
        stripeCustomerId: abo.customer,
        stripeSubscriptionId: abo.id,
        // Code promo à 100 % pour toujours : l'appli dit « rien à régler », jamais un prix ni un prochain prélèvement.
        gratuit: regles.materielOffert(commande.data()) || null,
        majLe: FieldValue.serverTimestamp(),
      },
      rev: FieldValue.increment(1),
    });
    // Pause finie : ses jours ne seront pas comptés dans le mois (pause-impaye.js).
    if (statut !== 'suspendu' && actuel && actuel.statut === 'suspendu' && actuel.stripeSubscriptionId === abo.id && regles.enMillis(actuel.suspenduLe)) {
      tx.set(db.doc(`commandes/${abo.id}`), { pausesImpaye: FieldValue.arrayUnion({ debut: regles.enMillis(actuel.suspenduLe), fin: Date.now() }) }, { merge: true });
    }
    // Suspendue pour impayé puis arrêtée (C2) : pas de dernier mois en plus de la dette (prelevementDernierMois).
    if (statut === 'resilie' && actuel && actuel.statut === 'suspendu') {
      tx.set(db.doc(`commandes/${abo.id}`), { dernierMois: { statut: 'aucun', motif: 'famille suspendue pour impayé', le: FieldValue.serverTimestamp() } }, { merge: true });
    }
    return { avis: regles.avisPaiement(actuel, statut), graceJusqua, premiereFois: !(actuel && actuel.stripeSubscriptionId === abo.id) };
  });
  // Arrêt prévu gardé aussi sur la commande : l'admin le montre même pour un abonnement qui n'est pas celui de la famille.
  const arretLe = abo.cancel_at ? abo.cancel_at * 1000 : (abo.cancel_at_period_end ? finDePeriodeMs(abo) : null);
  await db.doc(`commandes/${abo.id}`).set({ fid, statutStripe: abo.status, resiliationLe: versTimestamp(arretLe), arretAnnulable: arretAnnulable(abo),
    autreAbonnement: (changement && changement.garde) || null }, { merge: true });
  await attendreRestitution(abo);
  if (changement && changement.garde) {
    // Deuxième abonnement pour la même famille : la famille garde le sien, Tanguy voit les deux commandes dans l'admin.
    if (regles.STRIPE_VIVANTS.includes(abo.status)) logger.warn(`Famille ${fid} : deux abonnements en cours (${changement.garde} gardé, ${abo.id} à arrêter).`);
    return;
  }
  // L'abonnement suivi s'arrête alors qu'une autre commande de la famille vit encore chez Stripe (deux commandes
  // reliées, celle d'à côté mise de côté par « garde ») : la famille suit celle-là, sinon elle resterait
  // « résiliée » (tablette en pause, suppression ou 2e abonnement possibles) pendant que le client paie.
  if (changement && !regles.STRIPE_VIVANTS.includes(abo.status)) {
    const autre = await autreAbonnementVivant(fid, abo.id);
    if (autre) {
      logger.info(`Famille ${fid} : ${abo.id} fini, la famille suit ${autre}.`);
      await appliquer(fid, autre);
      return;
    }
  }
  if (abo.metadata.fid !== fid) {
    await stripe().subscriptions.update(abo.id, { metadata: { ...abo.metadata, fid } });
  }
  if (changement && changement.premiereFois) await promouvoirPayeur(fid, commande.exists ? commande.get('email') : null);
  if (changement && changement.avis) await prevenirPaiement(fid, abo.id, changement.avis, changement.graceJusqua);
}

// Autre commande Stripe de la famille dont l'abonnement vit encore (relu chez Stripe), ou null.
async function autreAbonnementVivant(fid, sauf) {
  const commandes = await db.collection('commandes').where('fid', '==', fid).get();
  const candidates = commandes.docs.filter((d) => d.id !== sauf && d.id.startsWith('sub_') && !d.get('offerte'))
    .sort((a, b) => (b.get('creeLe')?.toMillis?.() || 0) - (a.get('creeLe')?.toMillis?.() || 0));
  for (const d of candidates) {
    const abo = await passerOfferte.lire(stripe(), d.id);
    if (abo && regles.STRIPE_VIVANTS.includes(abo.status)) return d.id;
  }
  return null;
}

// Celui qui a payé la commande devient responsable de la famille s'il en est un simple proche (B1, Tanguy
// 2026-10-27) : il voit l'abonnement et peut résilier. Le propriétaire reste celui qui a installé.
// Celui qui paie est aussi noté sur la famille (payeurUid, 6e passe « états de transition », 10/12) : un autre
// responsable pouvait lui retirer son rôle ou le retirer de la famille. Il payait encore, recevait « Réglez le
// paiement dans l'appli, Réglages, Mon profil… » et ne pouvait plus ni payer ni résilier depuis l'appli (« ancien
// payeur »). Tant que l'abonnement court, firestore.rules et l'appli le gardent responsable, comme le créateur.
async function promouvoirPayeur(fid, email) {
  if (!email) return;
  const membres = await db.collection(`families/${fid}/members`).where('email', '==', String(email).toLowerCase()).get();
  const ref = db.doc(`families/${fid}`);
  await db.runTransaction(async (tx) => {
    const fam = await tx.get(ref);
    if (!fam.exists) return;
    const admins = fam.get('admins') || [];
    const actifs = membres.docs
      .filter((m) => m.get('role') === 'famille' && (m.get('status') || 'active') === 'active').map((m) => m.id);
    const champs = {};
    // Le créateur est déjà protégé par les règles : pas besoin de le noter.
    const payeur = actifs.find((uid) => uid !== fam.get('createdBy')) || null;
    if (payeur && fam.get('payeurUid') !== payeur) champs.payeurUid = payeur;
    // Le payeur d'avant (reprise par un autre, ou par le créateur lui-même) ne paie plus : plus protégé (passe sécurité
    // lot v, 10/12). Sans cela, le nouveau payeur ne pouvait plus le retirer de la famille.
    if (!payeur && fam.get('payeurUid')) champs.payeurUid = FieldValue.delete();
    const nouveaux = actifs.filter((uid) => uid !== fam.get('createdBy') && !admins.includes(uid));
    if (nouveaux.length && admins.length + nouveaux.length <= 10) champs.admins = [...admins, ...nouveaux];
    if (typeof champs.payeurUid === 'string' && !(champs.admins || admins).includes(champs.payeurUid)) delete champs.payeurUid;
    if (Object.keys(champs).length) tx.update(ref, champs);
  });
}

// Paiement échoué ou Papote en pause (C1) : notification aux responsables et e-mail à l'adresse de la commande.
// Avant, personne n'était prévenu par Papote (la tablette disait pourtant « la famille a été prévenue »).
async function prevenirPaiement(fid, commandeId, avis, graceJusqua) {
  try {
    const [fam, commande] = await Promise.all([db.doc(`families/${fid}`).get(), db.doc(`commandes/${commandeId}`).get()]);
    if (!fam.exists) return;
    const nom = require('./nom-famille').nomOuProche(fam);
    // Décès déclaré (5e passe « états de transition », 10/12) : le mois en cours se prélève encore jusqu'à la date
    // d'arrêt, et un refus de la banque envoyait « La tablette de Mamie se mettra en pause le … » sur les téléphones,
    // puis « Papote est en pause … tout reviendra ». Maintenant : pas de notification, un seul e-mail sobre au refus,
    // rien à la mise en pause (la tablette ne sert plus) ; l'impayé reste visible dans Stripe et dans l'admin.
    const deces = (commande.exists && commande.get('motif') === 'deces') || (fam.get('fin') && fam.get('fin').etat === 'deces');
    if (deces) {
      const email = avis === 'impaye' && commande.exists && commande.get('email');
      if (email) await envoyerMail(email, mail.pourFamille(mail.paiementEchoue({ nom: commande.get('nom'), famille: require('./nom-famille').nomDonne(fam), lien: `${APPLI_FAMILLE}?abonnement=1`, deces: true }), fid));
      await require('./journal-alertes').noter(db, { genre: avis === 'impaye' ? 'impaye' : 'pause', fid });
      return;
    }
    // Payé par carte : l'e-mail annonce le prélèvement pour la suite, l'appli le propose une fois le retard réglé (Tanguy, 29/12).
    const { moyen } = await lireMoyen(commandeId).catch(() => ({ moyen: null }));
    const carte = moyen === 'carte' && !carteAttendue.deLaFamille(fam.data());
    if (carte && avis === 'impaye') await fam.ref.update({ 'paiement.moyen': 'carte', 'paiement.refusLe': Timestamp.fromMillis(Date.now()) });
    const responsables = await responsablesActifs(db, fid, fam.data(), { logger });
    const pauseLe = graceJusqua || Date.now() + regles.DELAI_GRACE_JOURS * 24 * 3600e3;
    const notification = avis === 'impaye'
      ? { titre: 'Le paiement de Papote n\'a pas abouti', texte: `La tablette ${mail.deOuD(nom)}${nom} se mettra en pause le ${mail.dateEnClair(pauseLe)}. Touchez pour régler.` }
      : { titre: 'Papote est en pause', texte: `L'abonnement ${mail.deOuD(nom)}${nom} n'a pas été réglé. Touchez pour régler : tout reviendra.` };
    // Le soir et la nuit (heures.js), la notification attend 8 h (avisPaiementDuMatin) ; l'e-mail part tout de suite.
    const envois = [require('./heures').deJour()
      ? push.envoyer(db, fid, responsables, { type: 'alerte', groupe: 'alerte-paiement', ...notification, fid, abonnement: '1' }, 24 * 3600, { secoursParMail: true })
      : db.doc(`avisAuMatin/${fid}`).set({ avis, commandeId: commandeId || null, graceJusqua: graceJusqua || null, le: FieldValue.serverTimestamp() })];
    const email = commande.exists && commande.get('email');
    if (email) {
      const infos = { nom: commande.get('nom'), famille: require('./nom-famille').nomDonne(fam), pauseLe, carte, lien: await require('./regler').lienPour(commande.ref).catch(() => undefined) };
      envois.push(envoyerMail(email, mail.pourFamille(avis === 'impaye' ? mail.paiementEchoue(infos) : mail.papoteEnPause(infos), fid)));
    }
    (await Promise.allSettled(envois)).filter((r) => r.status === 'rejected')
      .forEach((r) => logger.error(`Famille ${fid} : avis « ${avis} » non envoyé`, r.reason));
    await require('./journal-alertes').noter(db, { genre: avis === 'impaye' ? 'impaye' : 'pause', fid });
  } catch (e) {
    logger.error(`Famille ${fid} : avis « ${avis} »`, e.message);
  }
}

// Commande offerte (gestionCommandeOfferte, les mamies) reliée à sa famille, par la tablette ou par son code :
// pas d'abonnement Stripe, la famille passe « offerte » (jamais en pause). Un abonnement payant en cours l'emporte.
async function appliquerOfferte(fid, commande) {
  const ref = db.doc(`families/${fid}`);
  const reliee = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return false;
    if (['actif', 'impaye', 'suspendu'].includes(snap.get('abonnement.statut'))) {
      logger.warn(`Famille ${fid} : abonnement payant en cours, commande offerte ${commande.id} pas reliée.`);
      return false;
    }
    tx.update(ref, {
      'abonnement.statut': 'offert', 'abonnement.formule': commande.get('formule') || null,
      'abonnement.majLe': FieldValue.serverTimestamp(), 'abonnement.par': 'commande offerte',
      rev: FieldValue.increment(1),
    });
    return true;
  });
  if (reliee) {
    await commande.ref.update({ fid });
    await promouvoirPayeur(fid, commande.get('email'));
  }
}

// Début d'un retour de fin de contrat : champs à écrire sur la commande avec la restitution. Une étiquette de retour
// d'un remplacement (panne, casse) restée sur la commande est rangée à part, ou reprise si la panne attend encore
// la même tablette (statuts.retourAuDebutDeRestitution, 2e passe du 10/12). À écrire avec update (chemins pointés).
function champsDebutRestitution(c, restitution) {
  const { archiver, reprendre } = statuts.retourAuDebutDeRestitution(c);
  if (reprendre) {
    // L'e-mail au client part avec commandeModifiee (étiquette de fin de contrat) ; l'avis à Papote une seule fois.
    Object.assign(restitution, { etiquette: reprendre.url || null, qr: reprendre.qr || null, etiquetteLe: Timestamp.now(), avisLe: Timestamp.now() });
  }
  return {
    restitution,
    ...(archiver ? {
      'etiquettes.retour': FieldValue.delete(),
      'etiquettes.retoursPasses': FieldValue.arrayUnion({ ...archiver, sens: 'retour', rangeeLe: Date.now(), raison: 'retour d\'un remplacement, avant la fin de contrat' }),
    } : {}),
  };
}

// Fin d'un abonnement avec tablette incluse : la tablette est attendue sous 30 jours (60 après un décès).
async function attendreRestitution(abo) {
  if (abo.status !== 'canceled' || abo.metadata.tablette !== 'incluse') return;
  // « Colis revenu » : la tablette est déjà chez Papote. Ce message arrive souvent avant que la commande soit notée annulée.
  if (abo.metadata.annulation === 'colis-revenu') return;
  const ref = db.doc(`commandes/${abo.id}`);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    // Rien à rendre si la tablette n'est jamais partie.
    if (snap.exists && (snap.get('restitution') || ['a-preparer', 'paiement-en-attente', 'annulee'].includes(snap.get('expedition')))) return;
    const fin = (abo.ended_at || abo.canceled_at || Math.floor(Date.now() / 1000)) * 1000;
    // Après un décès : 60 jours au lieu de 30 (Tanguy, 5/11).
    const deces = snap.get('motif') === 'deces' || (abo.metadata || {}).motif === 'deces';
    const restitution = { statut: 'attendue', avant: versTimestamp(regles.limiteRestitution(fin, { deces })) };
    if (snap.exists) tx.update(ref, champsDebutRestitution(snap.data(), restitution));
    else tx.set(ref, { restitution }, { merge: true });
  });
}

// ---------- Site vitrine ----------

// Empreinte d'une demande de paiement du site : tout ce que la page a envoyé, sauf le numéro de relance.
function cleDemande(query) {
  const champs = Object.entries(query).filter(([k, v]) => typeof v === 'string' && k !== 'relance').sort(([a], [b]) => (a < b ? -1 : 1));
  return require('node:crypto').createHash('sha256').update(JSON.stringify(champs)).digest('hex').slice(0, 32);
}

// Empreinte de la commande elle-même : qui la passe, pour qui, livrée où.
function cleCommande({ email, formule, nom, relais }) {
  return require('node:crypto').createHash('sha256').update(JSON.stringify([email, formule, nom || '', relais.id])).digest('hex').slice(0, 32);
}
// Cette commande vient-elle d'être payée (ou son prélèvement lancé) ? Le retour vers « Merci » peut se perdre (4G coupée) :
// la page de commande, encore remplie, proposait alors de payer, et 60 € et un deuxième abonnement partaient (01/01).
// Une heure, comme la page de commande ; une commande annulée ou refusée se repasse tout de suite.
const DEJA_PASSEE_MS = 60 * 60 * 1000;
async function dejaPassee(demande, ouverts) {
  const memes = await db.collection('commandes').where('demande', '==', demande).get();
  if (memes.docs.some((d) => d.get('expedition') !== 'annulee' && !d.get('retractation')
    && Date.now() - (regles.enMillis(d.get('creeLe')) || 0) < DEJA_PASSEE_MS)) return true;
  // Payée à l'instant, le message de Stripe n'est pas encore arrivé.
  for (const r of ouverts.filter((x) => x.session && x.demande === demande)) {
    const s = await pageLue(r.session);
    if (s && s.status === 'complete' && !(await db.doc(`commandes/${s.subscription}`).get()).get('expedition')) return true;
  }
  return false;
}
// Page de paiement chez Stripe, ou null si elle n'existe pas. Stripe muet : l'erreur remonte, on n'ouvre pas une deuxième
// page sans savoir si la première est payée (01/01).
async function pageLue(session) {
  try {
    return await stripe().checkout.sessions.retrieve(session, PRESSE);
  } catch (e) {
    if (stripeMuet(e)) throw e;
    return null;
  }
}

// Page de paiement remplacée par une nouvelle : fermée chez Stripe (elle ne peut plus être payée), tablette rendue.
// Si Stripe refuse de la fermer (déjà payée, déjà expirée), la tablette est rendue quand même : une page payée
// devient une commande, comptée à part. Stripe muet : l'erreur remonte, l'ancienne page pourrait encore être payée.
async function fermerPaiement(r) {
  if (r.session) {
    await stripe().checkout.sessions.expire(r.session, {}, PRESSE).catch((e) => {
      if (stripeMuet(e)) throw e;
      logger.warn(`Page de paiement ${r.session} pas fermée`, e.message);
    });
  }
  await stock.remplacer(db, r.doc);
}

// 512 Mo : elle relit les cartes 4G (voir « couverture »).
exports.commander = onRequest({ secrets: [STRIPE_SECRET, MAIL_MOT_DE_PASSE], memory: '512MiB' }, async (req, res) => {
  if (req.method === 'OPTIONS') { res.status(204).end(); return; } // signe de garde-au-chaud.js : rien d'autre à faire
  if (!commandePermise(req)) {
    // Commandes pas encore ouvertes (COMMANDES_OUVERTES=non) : l'accueil le dit calmement et propose
    // « Être prévenu » (avant 07/12 : une ancre #lancement qui n'existait plus, retour à l'accueil sans un mot).
    res.redirect(303, `${SITE_VITRINE.value()}/?bientot=1#prevenir`);
    return;
  }
  const tablette = 'incluse';
  // L'offre sur la box (19,90 €, sans carte SIM) est ouverte sans attendre NOVA (Tanguy, 29/12) : seul le crédit d'impôt en dépend.
  const formule = regles.formuleVendue(req.query.formule, req.query.tablette || tablette, { box: true });
  if (!formule) {
    res.redirect(303, `${SITE_VITRINE.value()}/#tarifs`);
    return;
  }
  // Couverture 4G vérifiée par Papote à l'adresse du proche (Tanguy, 2026-10-29), à nouveau ici : la page ne
  // laisse payer que si elle passe, mais un lien ancien ou modifié ne doit pas ouvrir le paiement.
  // Sur la box du proche, pas de carte SIM : ni ville ni 4G (Tanguy, 30/12), seulement le nom donné au proche.
  const surBox = formule === regles.FORMULE_BOX;
  const proche = surBox ? {} : await couverture.procheDepuisRequete(req.query);
  // Chaque refus dit son motif à la page de commande (audit du 11/11) : avant, elle revenait remplie sans un mot.
  if (!surBox && !(proche && proche.eligible)) {
    res.redirect(303, `${SITE_VITRINE.value()}/commande.html?refus=4g`);
    return;
  }
  // « Comment l'appelez-vous ? » (Tanguy, 09/12) : la famille porte ce nom dès le paiement, plus de « Votre proche ».
  // Absent (lien d'avant) : on ne refuse pas le paiement, l'appli le demandera.
  const nomDuProche = require('./nom-famille').nomALaCommande(req.query.pnom);
  if (nomDuProche) proche.nom = nomDuProche;
  // Sans point relais, retour à la page de choix du point relais.
  const relais = livraison.relaisDepuisRequete(req.query);
  if (!relais) {
    res.redirect(303, `${SITE_VITRINE.value()}/commande.html?formule=${formule}&tablette=${tablette}&refus=relais`);
    return;
  }
  const email = emailValide(req.query.email);
  // La page demande toujours l'e-mail : sans lui, c'est un programme qui appelle en direct pour échapper à la limite par e-mail.
  if (!email) {
    res.redirect(303, `${SITE_VITRINE.value()}/commande.html?formule=${formule}`);
    return;
  }
  // Adresse qui ne peut rien recevoir (domaine inexistant) : dite avant de payer (Tanguy, 31/12). Pas sur les émulateurs
  // (parcours et essais avec le vrai Stripe de test compris) : leurs adresses @exemple.fr n'existent pas.
  if (!require('./connexion').enEmulateur() && !(await require('./domaine-email').recoitDesEmails(email, { logger }))) {
    logger.info(`commander : ${email.split('@').pop()} ne reçoit pas d'e-mails`);
    res.redirect(303, `${SITE_VITRINE.value()}/commande.html?formule=${formule}&refus=email`);
    return;
  }
  const accord = req.query.accord === '1';
  try {
    // Une seule page de paiement ouverte par e-mail (stock.js, audit du 11/11) : la même demande rouvre la même
    // page Stripe ; une demande modifiée (autre relais, autre nom) ferme l'ancienne page et rend sa tablette.
    const cle = cleDemande(req.query);
    const ouverts = await stock.paiementsOuverts(db, email);
    const demande = cleCommande({ email, formule, nom: nomDuProche, relais });
    if (await dejaPassee(demande, ouverts)) {
      res.redirect(303, `${SITE_VITRINE.value()}/commande.html?deja=1`);
      return;
    }
    // Moins de 10 minutes devant elle : une page neuve, sinon elle se fermait pendant que le client tapait sa carte (01/01).
    const meme = ouverts.find((r) => r.url && r.cle === cle && r.resteMs > 10 * 60e3);
    if (meme) {
      res.redirect(303, meme.url);
      return;
    }
    for (const r of ouverts) await fermerPaiement(r);
    // Trop de pages de paiement ouvertes sans payer (stock.js) : la page de commande le dit.
    const ip = stock.adresseVisiteur(req);
    if (await stock.tropDEssais(db, { ip, email })) {
      logger.warn(`commander : trop d'essais${email ? ' (e-mail donné)' : ''}`);
      res.redirect(303, `${SITE_VITRINE.value()}/commande.html?trop=1`);
      return;
    }
    // Plus de tablette à vendre (stock.js) : la page de commande devient « Être prévenu », l'e-mail tapé repris
    // (10/12 ; avant, retour à l'accueil).
    const reservation = await reserverTablette({ ip, email });
    if (!reservation) {
      await prevenirTablettesRetenues().catch((e) => logger.error('Tablettes retenues : Papote pas prévenu', e.message));
      res.redirect(303, `${SITE_VITRINE.value()}/commande.html?complet=1${await stock.victimeDeSonSucces(db) ? '&succes=1' : ''}`);
      return;
    }
    const session = await sessionPaiement({ formule, tablette, relais, proche, email, accord, reservation, paie: regles.payeurAnnonce(req.query.paie), demande });
    await stock.noterSession(db, reservation.doc, { session: session.id, url: session.url, cle, demande })
      .catch((e) => logger.error('Page de paiement non notée sur la réservation', e.message));
    // Lien d'une relance : le panier d'origine est déjà noté.
    if (email && !req.query.relance) {
      await noterPanier(session.id, { email, accord, formule, relais, query: req.query })
        .catch((e) => logger.error('Panier non noté', e.message));
    }
    await servicesExternes.noter(db, { paiement: { ok: true } });
    res.redirect(303, session.url);
  } catch (e) {
    await servicesExternes.noter(db, { paiement: { ok: false, cause: e && (e.code || e.type || e.name) } });
    // Retour sur la page de commande, encore remplie, qui dit de réessayer (avant : une ligne de texte brut à
    // l'adresse cloudfunctions.net, illisible sur un téléphone et sans bouton).
    logger.error('commander', e);
    res.redirect(303, `${SITE_VITRINE.value()}/commande.html?erreur=1`);
  }
});

// ---------- Appli famille ----------

// Le client Stripe `id` si son adresse est celle du compte qui paie, sinon null (un nouveau client sera créé à son
// adresse). Client effacé ou sans adresse : null aussi. Stripe illisible : on ne devine pas, le paiement attend.
async function clientStripeDe(id, email) {
  if (!id) return null;
  let c;
  try {
    c = await stripe().customers.retrieve(id);
  } catch (e) {
    if (e && (e.statusCode === 404 || e.code === 'resource_missing')) return null;
    logger.warn(`Client Stripe ${id} illisible avant un paiement`, e && e.message);
    throw new HttpsError('unavailable', 'Le paiement ne peut pas s\'ouvrir pour le moment : réessayez dans quelques minutes.');
  }
  return regles.memeClient(c, email) ? id : null;
}

// Une seule page de paiement par famille depuis l'appli (01/01), comme par e-mail sur le site. Avant, deux responsables, ou
// un onglet resté ouvert, pouvaient payer chacun la leur : deux abonnements.
// reservations/famille-{fid} : la dernière page ouverte. Ne retient aucune tablette (bloque: false) ; effacée avec les autres
// réservations finies (stock.js).
const pageDeFamille = (fid) => db.doc(`reservations/famille-${fid}`);
const PAGE_APPLI_MS = 24 * 3600e3; // une page Stripe se ferme seule au bout de 24 h
async function paiementAppliDejaFait(fid) {
  const vue = (await pageDeFamille(fid).get()).data();
  if (!vue) return '';
  let s;
  try {
    s = await pageLue(vue.session);
    // Encore ouverte : fermée, et sa tablette rendue avant d'en mettre une autre de côté (la dernière du stock).
    if (s && s.status === 'open') {
      const ferme = await stripe().checkout.sessions.expire(vue.session, {}, PRESSE).catch((e) => { if (stripeMuet(e)) throw e; });
      if (ferme) await stock.liberer(db, (s.metadata || {}).reservation);
      else s = await pageLue(vue.session); // payée à l'instant
    }
  } catch (e) {
    logger.warn(`Famille ${fid} : dernière page de paiement illisible`, e.message);
    throw new HttpsError('unavailable', 'Le paiement ne peut pas s\'ouvrir pour le moment : réessayez dans quelques minutes.');
  }
  if (!s || s.status !== 'complete') return '';
  const c = (await db.doc(`commandes/${s.subscription}`).get()).data() || {};
  // Commande annulée, ou déjà reliée à la famille : l'état de la famille fait foi.
  if (c.expedition === 'annulee' || c.fid) return '';
  return 'Votre paiement est déjà enregistré : l\'abonnement arrive dans un instant.';
}
// La nouvelle page prend la place ; l'ancienne est fermée chez Stripe. Deux demandes au même instant : la dernière gagne.
async function pageUnique(fid, session) {
  const avant = await db.runTransaction(async (tx) => {
    const v = (await tx.get(pageDeFamille(fid))).data();
    tx.set(pageDeFamille(fid), { session: session.id, bloque: false, creeLe: Timestamp.now(), expireLe: Timestamp.fromMillis(Date.now() + PAGE_APPLI_MS) });
    return v ? v.session : null;
  });
  if (avant) {
    await stripe().checkout.sessions.expire(avant, {}, PRESSE)
      .catch((e) => { if (stripeMuet(e)) logger.warn(`Page de paiement ${avant} pas fermée`, e.message); }); // sinon déjà finie
  }
  return { url: session.url };
}

exports.creerPaiement = onCall({ secrets: [STRIPE_SECRET, SENDCLOUD_API] }, async (request) => {
  const { uid, email } = compteVerifie(request);
  const { fid } = request.data || {};
  const tablette = 'incluse';
  // L'appli n'est pas le site : une famille qui existe déjà peut encore essayer son abonnement en clé de test.
  if (!commandesOuvertes() && !cleDeTest()) throw new HttpsError('failed-precondition', 'Les commandes ouvrent très bientôt.');
  const formule = regles.formuleVendue((request.data || {}).formule, (request.data || {}).tablette || tablette);
  if (!formule) throw new HttpsError('invalid-argument', 'Formule inconnue.');
  const fam = await familleDuResponsable(fid, uid);
  if (fam.abonnement && ['actif', 'impaye', 'offert'].includes(fam.abonnement.statut)) {
    throw new HttpsError('failed-precondition', 'Cette famille a déjà un abonnement.');
  }
  const dejaFait = await paiementAppliDejaFait(fid);
  if (dejaFait) throw new HttpsError('failed-precondition', dejaFait);
  // Le client Stripe de l'ancien abonnement n'est repris que si c'est la même personne (même adresse). Un autre
  // responsable qui reprend l'abonnement à son nom (celui qui payait est parti, décédé, ou ne veut plus payer) a son
  // propre client : avant le 09/12, sa commande, ses factures et les e-mails de paiement partaient au nom et à
  // l'adresse de l'ancien payeur. Les dettes de l'ancien abonnement restent vérifiées sur la famille (repriseRefusee).
  const client = await clientStripeDe(fam.abonnement && fam.abonnement.stripeCustomerId, email);
  // Famille suspendue pour impayé : pas de deuxième abonnement (60 € de plus, dette oubliée) ; le paiement en
  // retard se règle dans le portail Stripe (C3, Tanguy 2026-10-27).
  if (fam.abonnement && fam.abonnement.statut === 'suspendu' && fam.abonnement.stripeSubscriptionId) {
    throw new HttpsError('failed-precondition', 'Réglez d\'abord le paiement en retard (« Régler ») : tout reviendra automatiquement.');
  }
  // Abonnement fini : pas de reprise seule s'il a été arrêté par Papote ou s'il reste des mois impayés.
  const refusReprise = await repriseRefusee(fid, fam.abonnement);
  if (refusReprise) throw new HttpsError('failed-precondition', refusReprise);
  // Résiliée, tablette encore chez le proche (retour attendu) : reprise sans mise en service, et le retour
  // attendu est annulé au paiement (relierTabletteInstallee).
  if (fam.abonnement && fam.abonnement.statut === 'resilie' && await tabletteARendre(fid)) {
    // Colis de retour déjà déposé : la tablette revient, pas de reprise (comme pour Papote ; Tanguy, 4/11).
    if (await colisRetourParti(fid)) {
      throw new HttpsError('failed-precondition', 'Votre tablette est déjà en route vers Papote : attendez qu\'elle arrive, puis vous pourrez recommander.');
    }
    const session = await sessionPaiement({ formule: regles.formuleDeReprise(formule, fam.abonnement.formule), tablette, fid, email, client, dejaInstallee: true, reprise: true });
    return pageUnique(fid, session);
  }
  // Tablette déjà installée chez le proche (la famille naît au jumelage) : rien à envoyer, le premier
  // mois court dès aujourd'hui et le premier prélèvement tombe 30 jours plus tard.
  if (await tabletteInstallee(fid)) {
    const session = await sessionPaiement({ formule: regles.formuleDeReprise(formule, fam.abonnement && fam.abonnement.formule), tablette, fid, email, client, dejaInstallee: true });
    return pageUnique(fid, session);
  }
  const reservation = await reserverTablette({ ip: `compte:${request.auth.uid}`, email });
  if (!reservation) throw stock.ERREUR_COMPLET();
  const session = await sessionPaiement({ formule, tablette, fid, email, client, reservation });
  return pageUnique(fid, session);
});

// La page Stripe du client (carte ou compte enregistré, adresse, factures, changer de moyen de paiement) : à celui qui
// paie seulement (Tanguy, 10/12 : « Oui », passe sécurité du lot v). Avant, tout responsable l'ouvrait et voyait la fin de
// la carte et l'adresse de facturation du payeur. Un autre responsable passe par « Payer à la place ». Celui qui paie :
// l'adresse de la commande de l'abonnement en cours (changée par payeur.changer), sinon proprietaireEmail, sinon le
// payeur noté (payeurUid) ou le principal.
const PAS_LE_PAYEUR = 'Seule la personne qui paie l\'abonnement peut ouvrir cette page. Pour payer vous-même, touchez « Payer à la place ».';
async function adresseDuPayeur(fam) {
  const id = fam.abonnement && fam.abonnement.stripeSubscriptionId;
  if (id) {
    const c = await db.doc(`commandes/${id}`).get();
    const e = c.exists && typeof c.get('email') === 'string' ? c.get('email').trim().toLowerCase() : '';
    if (e) return e;
  }
  return typeof fam.proprietaireEmail === 'string' ? fam.proprietaireEmail.trim().toLowerCase() : '';
}
async function verifierPayeur(fam, { uid, email }) {
  const paie = await adresseDuPayeur(fam);
  const ok = paie ? paie === email : uid === (fam.payeurUid || fam.createdBy);
  if (!ok) throw new HttpsError('permission-denied', PAS_LE_PAYEUR);
}

// Nouveau payeur choisi dans l'admin, sa carte pas encore ajoutée (carte-attendue.js) : la page Stripe montre encore la
// carte et l'adresse de l'ancien. Il ajoute d'abord la sienne (payerALaPlace).
function verifierSaCarte(fam) {
  if (carteAttendue.deLaFamille(fam)) throw new HttpsError('failed-precondition', 'Ajoutez d\'abord votre carte : page « Abonnement et paiement », « Ajouter ma carte ».');
}

exports.portailClient = onCall({ secrets: [STRIPE_SECRET] }, async (request) => {
  const { uid, email } = compteVerifie(request);
  const fam = await familleDuResponsable((request.data || {}).fid, uid);
  await verifierPayeur(fam, { uid, email });
  verifierSaCarte(fam);
  const client = fam.abonnement && fam.abonnement.stripeCustomerId;
  if (!client) throw new HttpsError('failed-precondition', "Cette famille n'a pas encore d'abonnement.");
  const session = await stripe().billingPortal.sessions.create({
    customer: client,
    configuration: await configurationPortail(),
    return_url: APPLI_FAMILLE,
    locale: 'fr',
  });
  return { url: session.url };
});

// « Régler » dans l'appli : toute la somme en retard en une fois (regler.js). { url } de la page Stripe, null s'il n'y a plus rien
// à régler. Au payeur seulement : sa carte devient celle de l'abonnement.
exports.payerRetard = onCall({ secrets: [STRIPE_SECRET], maxInstances: 2 }, async (request) => {
  const { uid, email } = compteVerifie(request);
  const fam = await familleDuResponsable((request.data || {}).fid, uid);
  await verifierPayeur(fam, { uid, email });
  verifierSaCarte(fam);
  const id = fam.abonnement && fam.abonnement.stripeSubscriptionId;
  if (!id) throw new HttpsError('failed-precondition', "Cette famille n'a pas d'abonnement.");
  const url = await require('./regler').page({ stripe: stripe(), ref: db.doc(`commandes/${id}`), retour: `${APPLI_FAMILLE}?regle=ok&famille=${encodeURIComponent(request.data.fid)}`, annule: APPLI_FAMILLE });
  return { url, enRoute: !url && !!(await require('./regler').du(stripe(), id)) };
});

// Le bouton « Régler » des e-mails (mapapote.fr/regler, firebase.vitrine.json) : la même page, sans connexion.
exports.regler = onRequest({ secrets: [STRIPE_SECRET], maxInstances: 2 }, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { petitePage, lien } = require('./regler');
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.status(405).set('Allow', 'GET').end(); return; }
  if (req.query.fait === '1') { res.status(200).type('html').send(petitePage('Merci', 'Votre paiement est en cours. S\'il est refusé par la banque, vous recevrez un e-mail.')); return; }
  const c = String(req.query.c || '');
  const j = String(req.query.j || '');
  const snap = /^[A-Za-z0-9_]{5,80}$/.test(c) && /^[0-9a-f]{32}$/.test(j) ? await db.doc(`commandes/${c}`).get() : null;
  if (!snap || !snap.exists || snap.get('jetonRegler') !== j) {
    res.status(404).type('html').send(petitePage('Ce lien ne marche pas', 'Ouvrez le bouton du dernier e-mail de Papote, ou réglez dans l\'appli.'));
    return;
  }
  // Un antivirus qui ouvre les liens ne crée pas de page Stripe.
  if (req.method === 'HEAD') { res.status(200).end(); return; }
  try {
    // Nouveau payeur, sa carte pas encore ajoutée : il l'ajoute dans l'appli (payerALaPlace), qui règle aussi le retard.
    const fam = snap.get('carteAttendue') && snap.get('fid') ? await db.doc(`families/${snap.get('fid')}`).get() : null;
    if (fam && carteAttendue.deLaFamille(fam.data())) { res.redirect(303, `${APPLI_FAMILLE}?abonnement=1&famille=${encodeURIComponent(snap.get('fid'))}`); return; }
    const url = await require('./regler').page({ stripe: stripe(), ref: snap.ref, retour: 'https://mapapote.fr/regler?fait=1', annule: lien(c, j) });
    if (url) res.redirect(303, url);
    else if (await require('./regler').du(stripe(), c)) res.status(200).type('html').send(petitePage('C\'est en cours', 'Votre banque traite déjà le prélèvement : comptez quelques jours. Rien d\'autre à faire.'));
    else res.status(200).type('html').send(petitePage('Tout est réglé', 'Vous n\'avez plus rien à payer. Merci !'));
  } catch (e) {
    logger.error(`Commande ${c} : page « Régler » impossible`, e.message);
    res.status(503).type('html').send(petitePage('Un petit souci', 'La page de paiement ne répond pas. Réessayez dans quelques minutes.'));
  }
});

// Attestations fiscales de la famille (NOVA, attestations.js) : au payeur seulement, comme ses factures. [] tant que
// Papote n'a pas de numéro ou qu'aucune attestation n'est partie.
exports.mesAttestations = onCall({}, async (request) => {
  const { uid, email } = compteVerifie(request);
  const fid = (request.data || {}).fid;
  const fam = await familleDuResponsable(fid, uid);
  await verifierPayeur(fam, { uid, email });
  const snap = await db.collection('attestations').where('fid', '==', fid).get();
  return {
    attestations: snap.docs.map((d) => d.data()).filter((a) => a.statut === 'envoyee' && a.lien)
      .sort((a, b) => b.annee - a.annee)
      .map((a) => ({ annee: a.annee, montant: require('./attestations').euros(a.centimes), lien: a.lien })),
  };
});

// « Passer au prélèvement » (encart doré de l'accueil, Tanguy 10/11) : page Stripe du mandat SEPA, sans paiement.
// À la fin, le webhook (sepaEnregistre) fait de ce compte le moyen de paiement de l'abonnement.
exports.passerAuSepa = onCall({ secrets: [STRIPE_SECRET], maxInstances: 2 }, async (request) => {
  const { uid, email } = compteVerifie(request);
  const { fid } = request.data || {};
  const fam = await familleDuResponsable(fid, uid);
  // Le compte bancaire devient celui de l'abonnement : à celui qui paie seulement (sinon : « Payer à la place »).
  await verifierPayeur(fam, { uid, email });
  verifierSaCarte(fam);
  const abo = fam.abonnement || {};
  if (!abo.stripeCustomerId || !abo.stripeSubscriptionId) throw new HttpsError('failed-precondition', "Cette famille n'a pas d'abonnement.");
  // Un retard se règle d'abord : le mandat ne paierait rien, et la carte de « Régler » le remplacerait sans le dire.
  if (['impaye', 'suspendu'].includes(abo.statut)) throw new HttpsError('failed-precondition', 'Réglez d\'abord le paiement en retard (« Régler »).');
  const session = await stripe().checkout.sessions.create({
    mode: 'setup',
    currency: 'eur',
    payment_method_types: ['sepa_debit'],
    // Souvent le compte d'un proche : son adresse reste sur ce moyen de paiement, celle du client ne bouge pas (Tanguy, 29/12).
    billing_address_collection: 'required',
    customer: abo.stripeCustomerId,
    locale: 'fr',
    metadata: { sepa: '1', fid, abonnement: abo.stripeSubscriptionId, code: (await db.doc(`commandes/${abo.stripeSubscriptionId}`).get()).get('code') || '' },
    success_url: `${APPLI_FAMILLE}?sepa=ok&famille=${encodeURIComponent(fid)}`,
    cancel_url: APPLI_FAMILLE,
  });
  return { url: session.url };
});

// « Payer à la place de… » (page « Abonnement et paiement », Tanguy 09/12) : un responsable qui ne paie pas met son
// moyen de paiement sur la page Stripe, sans rien payer. Rien ne change tant que la page n'est pas validée : c'est le
// webhook (payeurEnregistre) qui fait de lui le payeur, pour que personne ne reçoive des factures à son nom
// prélevées sur la carte d'un autre.
exports.payerALaPlace = onCall({ secrets: [STRIPE_SECRET], maxInstances: 2 }, async (request) => {
  const { uid } = compteVerifie(request);
  const { fid } = request.data || {};
  const fam = await familleDuResponsable(fid, uid);
  const abo = fam.abonnement || {};
  // Choisi comme payeur dans l'admin : il ajoute sa carte par le même chemin.
  const attendue = carteAttendue.deLaFamille(fam);
  if (fam.createdBy === uid && !(attendue && attendue.uid === uid)) throw new HttpsError('failed-precondition', 'C\'est déjà vous qui payez l\'abonnement.');
  if (!abo.stripeCustomerId || !abo.stripeSubscriptionId || !['actif', 'impaye', 'suspendu'].includes(abo.statut)) {
    throw new HttpsError('failed-precondition', "Cette famille n'a pas d'abonnement en cours.");
  }
  // Un retard en cours : il est réglé avec ce nouveau moyen de paiement (payeurEnregistre), et la page le dit avant.
  const retard = abo.statut === 'actif' ? null : await require('./regler').annonce(stripe(), abo.stripeSubscriptionId);
  const session = await stripe().checkout.sessions.create({
    mode: 'setup',
    currency: 'eur',
    payment_method_types: ['card', 'sepa_debit'],
    // Son adresse postale, comme à la commande, et les mêmes conditions : sans son accord, il ne devrait rien à Papote en
    // cas d'impayé (payer pour un autre n'engage pas ; Tanguy, 29/12).
    billing_address_collection: 'required',
    // En retard, la page dit aussi la somme prélevée (un seul texte : sinon la somme effaçait l'accord sur les conditions).
    custom_text: { submit: { message: `${retard ? `${retard.texte} ` : ''}En validant, vous reprenez l'abonnement à votre nom et vous acceptez les [conditions générales de vente](${SITE_VITRINE.value()}/cgv.html).` } },
    customer: abo.stripeCustomerId,
    locale: 'fr',
    metadata: { payeur: '1', ...(retard ? { factures: retard.factures } : {}), fid, uid, abonnement: abo.stripeSubscriptionId },
    success_url: `${APPLI_FAMILLE}?payeur=ok&famille=${encodeURIComponent(fid)}`,
    cancel_url: `${APPLI_FAMILLE}?abonnement=1&famille=${encodeURIComponent(fid)}`,
  });
  return { url: session.url };
});

// Factures de la famille (page « Abonnement et paiement » de l'appli), les plus récentes d'abord.
exports.facturesFamille = onCall({ secrets: [STRIPE_SECRET] }, async (request) => {
  const fam = await familleGeree((request.data || {}).fid, request);
  const client = fam.abonnement && fam.abonnement.stripeCustomerId;
  if (!client) return { factures: [] };
  const { data } = await stripe().invoices.list({ customer: client, limit: 36 });
  return { factures: data.map(regles.factureClient).filter(Boolean) };
});

// Résiliation en ligne, sans engagement : l'abonnement s'arrête à la fin du mois en cours,
// qui est prélevé à l'arrêt (prelevementDernierMois).
// L'abonnement visé : celui de la famille, ou pour l'admin celui d'une commande précise de la famille (Tanguy,
// 30/10 : « Arrêter » sur une 2e commande arrêtait l'abonnement de la commande avec la tablette).
async function abonnementVise(fid, fam, request) {
  const { commande } = request.data || {};
  if (commande === undefined || commande === null) {
    const id = fam.abonnement && fam.abonnement.stripeSubscriptionId;
    if (!id) throw new HttpsError('failed-precondition', "Cette famille n'a pas d'abonnement.");
    return id;
  }
  if (request.auth.token.admin !== true) throw new HttpsError('permission-denied', 'Réservé à Papote.');
  if (typeof commande !== 'string' || !/^[A-Za-z0-9_]{5,80}$/.test(commande)) throw new HttpsError('invalid-argument', 'Commande illisible.');
  const c = await db.doc(`commandes/${commande}`).get();
  if (!c.exists || c.get('fid') !== fid) throw new HttpsError('failed-precondition', "Cette commande n'est pas reliée à cette famille.");
  return commande;
}

exports.resilierAbonnement = onCall({ secrets: [STRIPE_SECRET, MAIL_MOT_DE_PASSE, SENDCLOUD_API] }, avecHistorique('resilierAbonnement', async (request) => {
  const { fid } = request.data || {};
  const fam = await familleGeree(fid, request);
  const id = await abonnementVise(fid, fam, request);
  const parPapote = request.auth.token.admin === true && (request.data || {}).par === 'papote';
  const c = (await db.doc(`commandes/${id}`).get()).data();
  if (parPapote && c && !c.offerte && c.expedition !== 'annulee' && !regles.materielParti(c)) {
    throw new HttpsError('failed-precondition', 'La tablette n\'est pas encore partie : annulez plutôt la commande, le client est remboursé.');
  }
  // Commande encore annulable : même effet que « Annuler ma commande », plus avantageux (conditions de vente, article 6).
  // L'appli ne montre que ce bouton-là ; ceci couvre un écran resté ouvert ou mal chargé.
  if (!parPapote && annulable(c)) {
    const deces = (request.data || {}).motif === 'deces';
    if (deces) await noterDeces(id);
    return { le: Date.now(), annulee: true, ...await annulerSurDemande({ id, ref: db.doc(`commandes/${id}`), fid, deces }) };
  }
  // Déjà annulée avant l'envoi (bouton retouché) : pas de résiliation en plus, ni son e-mail.
  if (!parPapote && c && c.expedition === 'annulee' && c.retractation) {
    throw new HttpsError('failed-precondition', c.remboursement && c.remboursement.statut === 'echec'
      ? 'La commande est déjà annulée. Le remboursement n\'est pas encore fait : nous le faisons à la main.'
      : 'La commande est déjà annulée.');
  }
  return arreterAbonnement({
    fid, fam, id, auteur: await auteurDuGeste(fid, request),
    // Arrêté depuis l'admin (impayé, abus…) : le client ne peut pas le reprendre seul (Tanguy, 30/10).
    parPapote,
    admin: request.auth.token.admin === true,
    // Décès du proche (audit « mauvais jours », 5/11) : même arrêt (fin du mois, CGV), mais des e-mails de deuil
    // (resiliationEnregistree, retourTablette, rappelRestitution) et plus aucune nouvelle de Papote (campagnes) à cette adresse ; l'e-mail le dit sans promettre « aucun e-mail ».
    deces: (request.data || {}).motif === 'deces',
  });
}));

// Résiliation sans compte depuis le site (resilier.html, audit A13 validé par Tanguy le 12/11 : obligation légale de
// résilier « en trois clics » sans se connecter). Le client donne l'adresse e-mail de la commande et son numéro de
// commande ; une première demande montre la date d'arrêt, la seconde (confirmer: true) arrête l'abonnement comme
// « Résilier » dans l'appli (fin du mois en cours, e-mail de confirmation à l'adresse de la commande).
// Tant que la commande peut être annulée (avant l'envoi, puis 30 jours après la réception ; conditions de vente, article
// 6), la page l'annule comme « Annuler ma commande » dans l'appli : la première demande renvoie « annulation », la
// seconde répond « annulee ».
// Réponse identique quand l'adresse ou le numéro ne correspondent pas : rien n'apprend qu'une commande existe.
// 20 essais par jour et par adresse IP (limites/resiliation-{ip haché}).
const RESILIATIONS_PAR_JOUR = 20;
exports.resilierSansCompte = onRequest({ cors: [/mapapote\.fr$/, /papote\.web\.app$/], maxInstances: 2, secrets: [STRIPE_SECRET, MAIL_MOT_DE_PASSE, SENDCLOUD_API] }, async (req, res) => {
  const d = req.method === 'POST' && req.body && typeof req.body === 'object' ? req.body : {};
  const email = emailValide(d.email);
  const code = regles.normaliserCode(typeof d.code === 'string' ? d.code : '');
  if (!email || !code) {
    res.status(400).json({ erreur: "Indiquez l'adresse e-mail de la commande et son numéro (XXXX-XXXX)." });
    return;
  }
  const jour = new Date().toISOString().slice(0, 10);
  // Dernier élément de X-Forwarded-For, celui ajouté par Google (le premier est écrit par le visiteur).
  const ip = stock.adresseVisiteur(req);
  const limite = db.doc(`limites/resiliation-${cleContact(ip || 'inconnue')}`);
  const trop = await db.runTransaction(async (tx) => {
    const l = await tx.get(limite);
    const n = l.exists && l.get('jour') === jour ? l.get('n') : 0;
    if (n >= RESILIATIONS_PAR_JOUR) return true;
    tx.set(limite, { jour, n: n + 1 });
    return false;
  });
  if (trop) {
    res.status(429).json({ erreur: 'Trop d\'essais aujourd\'hui. Réessayez demain, ou écrivez à contact@mapapote.fr.' });
    return;
  }
  const inconnue = () => res.status(404).json({ erreur: "Aucune commande ne correspond à cette adresse e-mail et à ce numéro. Vérifiez-les sur l'e-mail de confirmation de commande, ou écrivez à contact@mapapote.fr." });
  const trouvees = await db.collection('commandes').where('code', '==', code).limit(1).get();
  const commande = trouvees.empty ? null : trouvees.docs[0];
  if (!commande || String(commande.get('email') || '').trim().toLowerCase() !== email) { inconnue(); return; }
  const fid = commande.get('fid');
  const fam = fid ? (await db.doc(`families/${fid}`).get()).data() : null;
  const c = commande.data();
  const famille = fam ? require('./nom-famille').nomDonne(fam) : null;
  if (!regles.retractationARefaire(c) && (c.retractation || c.expedition === 'annulee')) {
    res.json({ etat: 'annulee', deja: true, famille, ...remboursementDit(c) });
    return;
  }
  // Prélèvement que la banque n'a pas encore confirmé : pas de famille encore, mais la commande s'annule déjà.
  if (!fam && c.expedition !== 'paiement-en-attente' && !regles.retractationARefaire(c)) {
    // Commande pas encore reliée à une famille (paiement en cours) : rien à arrêter en ligne pour l'instant.
    res.status(409).json({ erreur: 'Votre commande est encore en cours d\'enregistrement. Réessayez dans quelques minutes, ou écrivez à contact@mapapote.fr : nous l\'arrêtons pour vous.' });
    return;
  }
  if (annulable(c)) {
    try {
      if (d.confirmer !== true) {
        // etat et le : ce qu'attend une page du site restée ouverte depuis avant ce changement.
        res.json({ etat: 'a-confirmer', le: Date.now(), famille, annulation: {
          partie: regles.materielParti(c), montant: await montantPaye(commande.id), enAttente: c.expedition === 'paiement-en-attente',
        } });
        return;
      }
      await annulerSurDemande({ id: commande.id, ref: commande.ref, fid });
      logger.info(`Commande ${commande.id} : annulée depuis le site, sans compte.`);
    } catch (e) {
      // Commande annulée mais remboursement refusé par Stripe : Papote est déjà prévenu, le client est bien parti.
      if (e.code !== 'internal') {
        logger.error(`Commande ${commande.id} : annulation depuis le site impossible`, e.message);
        res.status(e.code === 'already-exists' ? 409 : 500).json({ erreur: e.code === 'already-exists' ? e.message
          : 'L\'annulation n\'a pas pu se terminer. Réessayez dans un instant, ou écrivez à contact@mapapote.fr : nous l\'annulons pour vous.' });
        return;
      }
    }
    res.json({ etat: 'annulee', famille, ...remboursementDit((await commande.ref.get()).data()) });
    return;
  }
  try {
    const abo = await stripe().subscriptions.retrieve(commande.id);
    if (abo.status === 'canceled') {
      res.json({ etat: 'termine', famille: require('./nom-famille').nomDonne(fam) });
      return;
    }
    // Arrêt automatique pour impayé : régler l'annulerait. Le client qui résilie ici est enregistré à son tour, comme dans l'appli.
    if (abo.cancel_at && !arretAnnulable(abo)) {
      res.json({ etat: 'deja', le: abo.cancel_at * 1000, famille: require('./nom-famille').nomDonne(fam) });
      return;
    }
    if (d.confirmer !== true) {
      const maintenant = Date.now();
      const le = regles.premierPrelevementDe(abo, maintenant) || regles.dateResiliation(finDePeriodeMs(abo), maintenant);
      // enPause : la page ne dit pas « tout continue de marcher » à une famille en pause pour impayé.
      const enPause = Boolean(fam && fam.abonnement && fam.abonnement.stripeSubscriptionId === commande.id && fam.abonnement.statut === 'suspendu');
      res.json({ etat: 'a-confirmer', le, famille: require('./nom-famille').nomDonne(fam), ...(enPause ? { enPause } : {}) });
      return;
    }
    const { le } = await arreterAbonnement({ fid, fam, id: commande.id, parPapote: false });
    logger.info(`Commande ${commande.id} : résiliée depuis le site, sans compte.`);
    res.json({ etat: 'resilie', le, famille: require('./nom-famille').nomDonne(fam) });
  } catch (e) {
    logger.error(`Commande ${commande.id} : résiliation depuis le site impossible`, e.message);
    res.status(500).json({ erreur: 'La résiliation n\'a pas pu être enregistrée. Réessayez, ou écrivez à contact@mapapote.fr : nous l\'arrêtons pour vous.' });
  }
});

// Ce que la page du site dit d'une commande annulée. le : jour de l'annulation.
function remboursementDit(c) {
  const r = c.remboursement || {};
  const le = c.retractation ? c.retractation.le : c.annuleeLe;
  return { le: regles.enMillis(le) || Date.now(), remboursement: r.statut || null, montant: r.montant || 0 };
}

// Arrêt de l'abonnement id de la famille fid à la fin du mois en cours : depuis l'appli, l'admin, ou tout seul après
// 30 jours de pause pour impayé (arretsImpayes, impaye : true).
// auteur : le responsable qui l'a demandé dans l'appli ({ email, prenom }), qui reçoit aussi l'e-mail s'il ne paie pas.
async function arreterAbonnement({ fid, fam, id, parPapote, admin = false, deces = false, impaye = false, auteur = null }) {
  const abo = await stripe().subscriptions.retrieve(id);
  const maintenant = Date.now();
  const le = regles.premierPrelevementDe(abo, maintenant) || regles.dateResiliation(finDePeriodeMs(abo), maintenant);
  // La famille qui touche encore « Résilier » (vieil onglet) après un arrêt de Papote ne le change pas en arrêt
  // « client », qu'elle pourrait ensuite reprendre seule.
  const resteParPapote = !admin && abo.cancel_at && abo.metadata.arretPar === 'papote';
  // Déjà arrêté chez Stripe (fin des relances de paiement) : la fiche de la famille est seulement remise à jour.
  if (impaye && abo.status === 'canceled') {
    await appliquer(fid, id);
    // Les mois impayés sont quand même réclamés (dette.js) : le premier rappel, à 7 jours, dira la somme.
    await noterDette(id);
    return { le: maintenant };
  }
  const sansMois = !impaye && (sansNouveauMois(abo, maintenant) || Boolean(abo.cancel_at && abo.metadata.arretImpaye));
  // Seul l'arrêt automatique s'annule quand le retard est réglé (continuerSiRegle). Un arrêt demandé par le client ou
  // par Papote, ou un décès, le remplace pour de bon ; et la tâche automatique ne prend jamais la place d'un arrêt déjà demandé.
  const etaitAuto = Boolean(abo.cancel_at && abo.metadata.arretAuto);
  const auto = impaye && (!abo.cancel_at || etaitAuto);
  const remplaceAuto = etaitAuto && !impaye && !deces;
  // La famille touche « Résilier » pendant l'arrêt automatique : l'arrêt tient, mais il n'a pas été décidé par Papote. Une fois
  // tout payé, elle peut reprendre seule, comme après l'arrêt automatique (Tanguy, 31/12 ; repriseRefusee).
  const autoAvant = !impaye && !parPapote && !deces && (etaitAuto || Boolean(abo.cancel_at && abo.metadata.arretAutoAvant));
  await stripe().subscriptions.update(id, {
    cancel_at: Math.ceil(le / 1000),
    proration_behavior: 'none',
    metadata: { ...abo.metadata, arretPar: parPapote || resteParPapote ? 'papote' : 'client',
      // L'e-mail de cet arrêt promet « Aucun nouveau mois ne sera prélevé » : la marque tient la promesse à la date d'arrêt,
      // même si le retard est réglé entre-temps (prelevementDernierMois). Une autre demande ne la retire pas.
      ...(impaye || sansMois ? { arretImpaye: '1' } : {}), arretAuto: auto ? '1' : '', arretAutoAvant: autoAvant ? '1' : '', ...(deces ? { motif: 'deces' } : {}) },
  });
  if (deces) await noterDeces(id);
  await appliquer(fid, id);
  // Deux responsables (ou deux onglets) qui demandent l'arrêt en même temps : un seul e-mail.
  // Arrêt demandé alors que l'automatique était annoncé (même date) : l'e-mail repart, car régler ne fait plus continuer l'abonnement.
  if (await premiereDemande(id, `arret-${Math.ceil(le / 1000)}${impaye ? '-auto' : ''}`)) {
    const c = (await db.doc(`commandes/${id}`).get()).data() || {};
    const montant = impaye ? regles.penaliteRestitution(c) : null;
    // Code promo à 100 % pour toujours : l'e-mail n'annonce aucun dernier mois.
    const gratuit = regles.materielOffert(c);
    // Mois restés impayés : notés pour être réclamés (dette.js, Tanguy 10/12), et dits dans l'e-mail avec le lien pour régler.
    const dette = impaye ? await noterDette(id) : null;
    // Résilié pendant un retard : la somme et son lien sont dans l'e-mail ; elle est réclamée après l'arrêt (dette.noterALaFin).
    const retard = impaye || deces ? null : await retardPourMail(id);
    const suspendue = !!fam.abonnement && fam.abonnement.stripeSubscriptionId === id && fam.abonnement.statut === 'suspendu';
    await mailArret(id, fam, (infos) => mail.resiliationEnregistree({ ...infos, le, parPapote, deces, impaye, montant, dette, retard, suspendue, sansMois: sansMois || gratuit, enPause: remplaceAuto }), auteur);
  }
  return { le };
}

// Ce qui est en retard au moment où l'on résilie. → { montant, lien } ou null ; ne lève pas.
async function retardPourMail(id) {
  try {
    const du = await require('./regler').du(stripe(), id);
    return du && du.montant ? { montant: du.montant, lien: await require('./regler').lienPour(db.doc(`commandes/${id}`)) } : null;
  } catch (e) {
    logger.warn(`Commande ${id} : retard illisible au moment de la résiliation`, e.message);
    return null;
  }
}

// Mois impayés à réclamer après l'arrêt pour impayé (dette.js). → { montant, lien } ou null ; ne lève pas.
async function noterDette(id) {
  try {
    return await require('./dette').noter({ stripe: stripe(), ref: db.doc(`commandes/${id}`), abonnementId: id });
  } catch (e) {
    logger.error(`Commande ${id} : mois impayés non notés`, e.message);
    return null;
  }
}

// Tout le retard est déjà en cours de prélèvement à la banque (SEPA, quelques jours) : ni pause ni arrêt pour l'instant. Refusé,
// il redevient « à payer » et la tâche suivante reprend son cours. Stripe illisible : comme s'il n'y avait rien en route.
async function retardEnRoute(id) {
  try {
    const du = id ? await require('./regler').du(stripe(), id) : null;
    return Boolean(du && du.enRoute);
  } catch (e) {
    logger.warn(`Commande ${id} : retard illisible chez Stripe`, e.message);
    return false;
  }
}

// Famille suspendue pour impayé depuis 30 jours (Tanguy, 11/11) : l'abonnement est arrêté par Papote, comme
// « Arrêter l'abonnement » dans l'admin. Le retour de la tablette suit ensuite son cours (rappel, matériel prélevé à J+30).
async function arretsImpayes() {
  const maintenant = Date.now();
  let n = 0;
  const suspendues = await db.collection('families').where('abonnement.statut', '==', 'suspendu').get();
  for (const snap of suspendues.docs) {
    const id = snap.get('abonnement.stripeSubscriptionId');
    if (id) {
      await require('./dette').rendrePayables(stripe(), id, { maintenant, ajuster: (facture) => retirerJoursDePause(facture, id) })
        .catch((e) => logger.error(`Famille ${snap.id} : mois en brouillon pas rendus payables`, e.message));
    }
    if (!regles.arretAutomatiqueDu(snap.get('abonnement'), maintenant)) continue;
    if (await retardEnRoute(id)) continue;
    try {
      const { le } = await arreterAbonnement({ fid: snap.id, fam: snap.data(), id, parPapote: true, impaye: true });
      logger.info(`Famille ${snap.id} : suspendue depuis 30 jours, abonnement arrêté le ${new Date(le).toISOString()}.`);
      n += 1;
    } catch (e) {
      // Reste dans « À faire » (suspendue depuis 30 jours) : nouvel essai le lendemain.
      logger.error(`Famille ${snap.id} : arrêt automatique pour impayé impossible`, e.message);
    }
  }
  return n;
}

// Décès noté sur la commande (e-mails de retour adaptés) ; l'adresse de la commande ne reçoit plus de nouvelles.
async function noterDeces(commandeId) {
  const ref = db.doc(`commandes/${commandeId}`);
  await ref.set({ motif: 'deces', motifLe: FieldValue.serverTimestamp() }, { merge: true });
  const email = (await ref.get()).get('email');
  if (email) {
    await db.doc(`contacts/${cleContact(String(email).toLowerCase())}`)
      .set({ email: String(email).toLowerCase(), consentement: false, desinscritLe: Date.now(), desinscritPar: 'deces' }, { merge: true });
  }
}

// Une demande (arrêt à telle date, reprise) n'est notée qu'une fois sur la commande : rejouée en même temps depuis
// deux téléphones ou deux onglets, elle ne vaut qu'un e-mail. Renvoie true la première fois.
async function premiereDemande(commandeId, cle) {
  const ref = db.doc(`commandes/${commandeId}`);
  return db.runTransaction(async (t) => {
    const snap = await t.get(ref);
    if (!snap.exists || snap.get('derniereDemande') === cle) return false;
    t.update(ref, { derniereDemande: cle });
    return true;
  });
}

// E-mail au client qui a payé (adresse de la commande) quand l'arrêt est demandé ou annulé ; si le geste vient d'un
// autre responsable de la famille (auteur), l'e-mail du payeur le dit, et ce responsable en reçoit une copie
// (regles.destinatairesArret, Tanguy 18/11).
async function mailArret(commandeId, fam, faire, auteur = null) {
  let c;
  try {
    c = await db.doc(`commandes/${commandeId}`).get();
  } catch (e) {
    logger.error(`Commande ${commandeId} : e-mail d'arrêt non parti`, e.message);
    return;
  }
  const nom = (c.exists && c.get('nom')) || null;
  const commun = { famille: require('./nom-famille').nomDonne(fam), tablettePretee: fam.abonnement && fam.abonnement.tablette !== 'achetee' };
  for (const d of regles.destinatairesArret(c.exists && c.get('email'), auteur)) {
    try {
      await envoyerMail(d.email, mail.pourFamille(faire(d.copie
        ? { ...commun, nom: auteur.prenom || null, copie: true, payeur: nom }
        : { ...commun, nom, par: d.par }), c.exists && c.get('fid')));
    } catch (e) {
      logger.error(`Commande ${commandeId} : e-mail d'arrêt non parti${d.copie ? ' (copie au responsable)' : ''}`, e.message);
    }
  }
}

exports.annulerResiliation = onCall({ secrets: [STRIPE_SECRET, MAIL_MOT_DE_PASSE, SENDCLOUD_API] }, avecHistorique('annulerResiliation', async (request) => {
  const { fid } = request.data || {};
  const fam = await familleGeree(fid, request);
  const id = await abonnementVise(fid, fam, request);
  const abo = await stripe().subscriptions.retrieve(id);
  const admin = request.auth.token.admin === true;
  const ref = db.doc(`commandes/${id}`);
  const commande = (await ref.get()).data() || {};
  const r = commande.restitution;
  if (!regles.reprisePossible(r, admin)) {
    throw new HttpsError('failed-precondition', admin
      ? 'La tablette est déjà en retour (abonnement fini, retour en main propre ou délai échu) : l\'abonnement ne peut plus être repris.'
      : 'La tablette est déjà en retour : écrivez-nous pour garder l\'abonnement.');
  }
  if (abo.metadata.arretPar === 'papote' && !admin) {
    throw new HttpsError('permission-denied', 'Papote a arrêté cet abonnement : écrivez-nous pour le reprendre.');
  }
  // Retour demandé avant la date d'arrêt, repris par Papote (Tanguy, 02/11) : le QR de retour pas encore déposé
  // est annulé (remboursé par Sendcloud), puis le retour lui-même, après Stripe.
  const retours = r ? [(commande.etiquettes || {}).retour, (commande.etiquettes || {}).retourAutre].filter((e) => e && e.colis) : [];
  if (retours.length) {
    const api = sendcloud.client(SENDCLOUD_API.value());
    const suivis = await Promise.all(retours.map((e) => api.suivi(e.colis)));
    if (!suivis.every((s) => sendcloud.nonDepose(s.statut))) {
      throw new HttpsError('failed-precondition', 'Le colis de retour est déjà déposé : la tablette revient, l\'abonnement ne peut plus être repris.');
    }
    for (const e of retours) await api.annuler(e.colis);
    await ref.update({
      'etiquettes.retour': FieldValue.delete(), 'etiquettes.retourAutre': FieldValue.delete(), 'restitution.autre': FieldValue.delete(),
      'etiquettes.annulees': FieldValue.arrayUnion(...retours.map((e) => ({ ...e, sens: 'retour', annuleeLe: Date.now(), par: 'reprise de l\'abonnement par Papote' }))),
      'restitution.etiquette': FieldValue.delete(), 'restitution.qr': FieldValue.delete(), 'restitution.etiquetteLe': FieldValue.delete(),
    });
  }
  // Arrêt demandé après un décès puis gardé (« Garder l'abonnement », décès déclaré par erreur ; 4e passe, 10/12) : le
  // motif « deces » restait sur la commande et chez Stripe. La famille restait « en deuil » pour toujours : plus
  // aucune alerte de tablette (alertes.finEnCours), accueil de l'appli muet (families/{fid}.fin), chat qui parle du
  // deuil, et un arrêt plus tard aurait encore donné 60 jours et des e-mails de condoléances. Le motif part avec
  // l'arrêt ; la trace reste (decesAnnule). Le désabonnement des e-mails d'information (noterDeces) reste : jamais
  // réabonné sans le demander.
  const deces = commande.motif === 'deces' || abo.metadata.motif === 'deces';
  await stripe().subscriptions.update(id, { cancel_at: '', metadata: { ...abo.metadata, arretPar: '', arretImpaye: '', arretAuto: '', arretAutoAvant: '', ...(deces ? { motif: '' } : {}) } });
  if (deces) await ref.update({ motif: FieldValue.delete(), motifLe: FieldValue.delete(), decesAnnule: { le: Date.now(), motifLe: commande.motifLe || null } });
  // Le retour disparaît (rien à rendre, plus de 200 € à prélever) ; un arrêt plus tard en recréera un.
  if (r) await ref.update({ restitution: FieldValue.delete(), retourAnnule: { le: Date.now(), par: 'papote', avant: r.avant || null } });
  await appliquer(fid, id);
  if (await premiereDemande(id, 'reprise')) await mailArret(id, fam, (infos) => mail.resiliationAnnulee({ ...infos, retourAnnule: !!(r && r.statut !== 'annulee') }), await auteurDuGeste(fid, request));
  return { ok: true };
}));

// Hospitalisation du proche (Tanguy, 2026-10-22) : sur justificatif, l'admin note l'hospitalisation jusqu'à une date
// (la tablette continue de marcher, pas d'alerte « ne répond plus »), ou la finit plus tôt. Un décès, lui, est une
// résiliation comme une autre.
// Règle (Tanguy, 12/11, A8) : un mois pendant lequel la tablette est en pause hospitalisation plus de 2 semaines n'est
// pas prélevé, le dernier mois à l'arrêt compris (abonnement.js, moisOffertHospitalisation). Les dates restent sur la
// commande (pause en cours, hospitalisations[] passées) ; le prochain prélèvement est annulé chez Stripe
// (pause_collection « void » jusqu'au lendemain de sa date) seulement si son mois compte plus de 2 semaines de pause.
// ajusterPauseStripe le recalcule à chaque changement et chaque matin (restitutions).
// Le premier mois suit la même règle, et le certificat arrive souvent après la sortie : { depuis } donne la date
// d'entrée, passée ; un mois déjà prélevé qui n'était pas dû est rendu (hospitalisation.js). { apercu: true } : dit ce que
// ces dates donnent, sans rien noter ni rendre.
const PAUSE_MAX_JOURS = 186;
const ENTREE_MAX_JOURS = 366; // certificat envoyé longtemps après
// Séjour passé en train d'être noté : un second appui au même instant, ou la tâche du matin, laisse le premier finir. Sans
// cela, si l'autre rendait le mois en premier, le client recevait aussi « Hospitalisation terminée : la suite ».
const SEJOUR_EN_COURS_MS = 5 * 60e3;
const sejourEnCours = (c) => Boolean(c && c.hospitalisationVerrou && Date.now() - c.hospitalisationVerrou < SEJOUR_EN_COURS_MS);
exports.pauseHospitalisation = onCall({ secrets: [STRIPE_SECRET, MAIL_MOT_DE_PASSE] }, avecHistorique('pauseHospitalisation', async (request) => {
  verifierAdmin(request, 'pauseHospitalisation');
  const { commande, jusqua, depuis, apercu } = request.data || {};
  if (typeof commande !== 'string' || !/^[A-Za-z0-9_]{5,80}$/.test(commande)) throw new HttpsError('invalid-argument', 'Commande manquante.');
  const ref = db.doc(`commandes/${commande}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Commande introuvable.');
  let abo;
  try {
    abo = await stripe().subscriptions.retrieve(commande);
  } catch (e) {
    throw new HttpsError('failed-precondition', 'Stripe ne connaît pas cet abonnement (commande de test ?).');
  }
  // Le client est prévenu par e-mail de la pause et de la reprise (2026-10-30) ; un échec d'envoi ne bloque pas.
  const prevenir = async (contenu) => {
    if (!snap.get('email')) return;
    try {
      await envoyerMail(snap.get('email'), contenu);
    } catch (e) {
      logger.error(`Commande ${commande} : e-mail de pause non parti`, e.message);
    }
  };
  const famille = snap.get('fid') ? require('./nom-famille').nomDonne(await db.doc(`families/${snap.get('fid')}`).get()) : null;
  const maintenant = Date.now();
  const enCours = (p) => p && regles.enMillis(p.jusqua) > maintenant;
  const qui = request.auth.token.email || request.auth.uid;
  if (jusqua == null) {
    // Fin de l'hospitalisation : la période passée est gardée (elle compte encore pour le mois en cours), une seule
    // fois même si « Reprendre » est touché deux fois.
    const fini = await db.runTransaction(async (tx) => {
      const p = (await tx.get(ref)).get('pause');
      if (!p) return false;
      const debut = regles.enMillis(p.debut != null ? p.debut : p.le) || maintenant;
      const fin = Math.min(regles.enMillis(p.jusqua) || maintenant, maintenant);
      tx.update(ref, {
        pause: FieldValue.delete(),
        ...(fin > debut ? { hospitalisations: FieldValue.arrayUnion({ debut, fin }), hospitalisationJusqua: fin } : {}),
      });
      return enCours(p);
    });
    const suite = await ajusterPauseStripe(commande);
    await rendreMoisHopital(ref, suite.finLe, qui);
    if (fini) await prevenir(mail.reprisePrelevements({ nom: snap.get('nom'), famille, prochain: suite.date && !regles.materielOffert(snap.data()) ? { le: suite.date, offert: suite.offert } : null, montant: suite.montant }));
    return { ok: true, reprise: true };
  }
  const fin = Number(jusqua);
  // Date d'entrée passée (certificat reçu après coup) ; sans elle, l'hospitalisation commence maintenant.
  const entree = depuis == null ? null : Number(depuis);
  if (entree != null && !(entree <= maintenant && entree >= maintenant - ENTREE_MAX_JOURS * JOUR_MS)) {
    throw new HttpsError('invalid-argument', 'La date d\'entrée doit être passée, de moins d\'un an.');
  }
  if (!Number.isFinite(fin) || fin > maintenant + PAUSE_MAX_JOURS * JOUR_MS || (entree == null && fin <= maintenant)) {
    throw new HttpsError('invalid-argument', 'Choisissez une date de sortie dans les 6 prochains mois.');
  }
  if (entree != null && fin <= entree) throw new HttpsError('invalid-argument', 'La date de sortie doit être après la date d\'entrée.');
  const passee = fin <= maintenant;
  // Un séjour passé se note même si l'abonnement est arrêté depuis : son dernier mois a pu être prélevé.
  if (!passee && !['trialing', 'active', 'past_due'].includes(abo.status)) {
    throw new HttpsError('failed-precondition', 'Pause possible seulement pour un abonnement en cours.');
  }
  // Tablette pas encore chez le proche : le premier mois n'a pas commencé.
  if (regles.premierPrelevementDe(abo, maintenant) && !regles.receptionDe(snap.data())) {
    throw new HttpsError('failed-precondition', 'La tablette n\'est pas encore arrivée : le premier mois n\'a pas commencé, rien ne sera prélevé avant.');
  }
  if (apercu === true) {
    // Les mêmes dates que l'écriture ci-dessous, sur une copie de la commande.
    const c = snap.data();
    const p = enCours(c.pause) ? c.pause : null;
    const debut = entree != null ? entree : p ? regles.enMillis(p.debut != null ? p.debut : p.le) : maintenant;
    const anciennes = [...(c.hospitalisations || []), ...(c.pause && (!p || passee) ? regles.periodesHospitalisation({ pause: c.pause }) : [])];
    const essai = { ...c, ...(passee ? { hospitalisations: [...anciennes, { debut, fin }] } : { hospitalisations: anciennes, pause: { motif: 'hospitalisation', debut, jusqua: fin } }) };
    const { offert, date, prelevements } = calculPause(abo, essai);
    const mois = await hospitalisation.moisARendre({ stripe: stripe(), id: commande, c: essai, finLe: abo.ended_at ? abo.ended_at * 1000 : null });
    return { ok: true, apercu: true, prochainOffert: offert, prochain: date, prelevements, mois: mois.map(({ mois: m, montant, action }) => ({ mois: m, montant, action })) };
  }
  if (passee) {
    // Séjour fini : gardé avec les autres, il ne met rien en pause. Le même noté deux fois ne compte qu'une fois.
    const nouveau = await db.runTransaction(async (tx) => {
      const c = (await tx.get(ref)).data() || {};
      const deja = (c.hospitalisations || []).some((h) => h.debut === entree && h.fin === fin);
      if (deja && sejourEnCours(c)) return null;
      tx.update(ref, { hospitalisationVerrou: maintenant,
        ...(deja ? {} : { hospitalisations: FieldValue.arrayUnion({ debut: entree, fin }), hospitalisationJusqua: Math.max(regles.enMillis(c.hospitalisationJusqua) || 0, fin), hospitalisationNoteeLe: maintenant }) });
      return !deja;
    });
    if (nouveau === null) return { ok: true, jusqua: fin, passee: true, deja: true, prochainOffert: calculPause(abo, (await ref.get()).data()).offert, rembourses: [], annules: [], echecs: [] };
    try {
      const suite = await ajusterPauseStripe(commande);
      const rendu = await rendreMoisHopital(ref, suite.finLe, qui);
      // Un seul e-mail : celui du mois rendu dit déjà tout.
      if (nouveau && !rendu.rembourses.length && !rendu.annules.length && suite.date && !regles.materielOffert(snap.data())) {
        await prevenir(mail.reprisePrelevements({ nom: snap.get('nom'), famille, prochain: { le: suite.date, offert: suite.offert }, montant: suite.montant }));
      }
      return { ok: true, jusqua: fin, passee: true, prochainOffert: suite.offert, ...rendu };
    } finally {
      await ref.update({ hospitalisationVerrou: FieldValue.delete() })
        .catch((e) => logger.warn(`Commande ${commande} : séjour noté, verrou pas retiré (il expire seul)`, e.message));
    }
  }
  // Pause déjà en cours : seule la date de fin change (prolongée ou raccourcie), le début reste. Pause finie : gardée
  // dans hospitalisations[], une nouvelle commence aujourd'hui.
  const nouvelle = await db.runTransaction(async (tx) => {
    const p = (await tx.get(ref)).get('pause');
    if (enCours(p)) {
      const memeDebut = entree == null || mail.dateEnClair(regles.enMillis(p.debut != null ? p.debut : p.le)) === mail.dateEnClair(entree);
      if (memeDebut && mail.dateEnClair(regles.enMillis(p.jusqua)) === mail.dateEnClair(fin)) return null; // même jour, deux appuis : pas de 2e e-mail
      tx.update(ref, { 'pause.jusqua': Timestamp.fromMillis(fin), hospitalisationJusqua: fin, ...(memeDebut ? {} : { 'pause.debut': entree }) });
      return false;
    }
    const ancienne = p && regles.periodesHospitalisation({ pause: p })[0];
    tx.update(ref, {
      pause: { motif: 'hospitalisation', debut: entree != null ? entree : maintenant, jusqua: Timestamp.fromMillis(fin), le: FieldValue.serverTimestamp() },
      hospitalisationJusqua: fin,
      ...(ancienne ? { hospitalisations: FieldValue.arrayUnion(ancienne) } : {}),
    });
    return true;
  });
  const { offert, prelevements, montant, finLe } = await ajusterPauseStripe(commande);
  // Date de sortie changée : l'e-mail repart avec les nouvelles dates, les premières ne sont plus vraies.
  if (nouvelle !== null) await prevenir(mail.pausePrelevements({ nom: snap.get('nom'), famille, jusqua: fin, montant, change: !nouvelle, prelevements: regles.materielOffert(snap.data()) ? [] : prelevements }));
  const rendu = await rendreMoisHopital(ref, finLe, qui);
  return { ok: true, jusqua: fin, prochainOffert: offert, ...rendu };
}));

// Mois déjà prélevés qui n'étaient pas dus : rendus, avec l'e-mail au client.
const rendreMoisHopital = (ref, finLe, par) => hospitalisation.rendre({ db, stripe: stripe(), ref, finLe, mail, envoyerMail, prevenirPapote, logger, par });

// Le prochain prélèvement de l'abonnement suit la règle des 2 semaines (A8) : annulé chez Stripe (pause_collection
// « void », reprise le lendemain de sa date) si son mois compte plus de 2 semaines d'hospitalisation, sinon prélevé.
// Rejouable : ne touche Stripe que si ce qui est en place diffère de ce qu'il faut. → { offert, date, finLe }.
// Le premier mois (« trialing ») suit la même règle : son prélèvement tombe à la fin de l'essai Stripe.
function calculPause(abo, c) {
  const finLe = abo.ended_at ? abo.ended_at * 1000 : null;
  if (!['trialing', 'active', 'past_due'].includes(abo.status)) return { offert: false, date: null, prelevements: [], montant: null, finLe };
  const date = finDePeriodeMs(abo);
  // Abonnement qui s'arrête à cette date : pas de prélèvement chez Stripe, le dernier mois suit la même règle
  // (prelevementDernierMois).
  const offert = Boolean(date) && regles.moisOffertHospitalisation(c, date);
  const prelevements = regles.prelevementsHospitalisation(c, date, {
    ancreMs: abo.billing_cycle_anchor ? abo.billing_cycle_anchor * 1000 : date, arretMs: abo.cancel_at ? abo.cancel_at * 1000 : null,
  });
  // Le prix du mois, seulement sans réduction en cours : avec un code promo, l'e-mail dit « comme d'habitude ».
  const prix = abo.items && abo.items.data[0] && abo.items.data[0].price;
  const montant = !c.codePromo && !(abo.discounts || []).length && prix && prix.unit_amount ? prix.unit_amount : null;
  return { offert, date, prelevements, montant, finLe };
}
async function ajusterPauseStripe(commande) {
  const abo = await stripe().subscriptions.retrieve(commande);
  const c = (await db.doc(`commandes/${commande}`).get()).data() || {};
  const calcul = calculPause(abo, c);
  const { offert, date } = calcul;
  if (!date) return calcul;
  // Date déjà passée de plus d'un jour (prélèvement fait ou annulé, Stripe pas encore à jour) : rien à poser.
  if (date + JOUR_MS <= Date.now()) return calcul;
  const voulu = offert ? Math.ceil((date + JOUR_MS) / 1000) : null;
  const pc = abo.pause_collection;
  const actuel = pc && (!pc.resumes_at || pc.resumes_at * 1000 > Date.now()) ? (pc.resumes_at || -1) : null;
  if (actuel !== voulu) {
    await stripe().subscriptions.update(commande, { pause_collection: voulu ? { behavior: 'void', resumes_at: voulu } : '' });
  }
  if (offert) await db.doc(`commandes/${commande}`).update({ moisOffertsHospitalisation: FieldValue.arrayUnion(date) });
  return calcul;
}

// La date de sortie prévue est passée sans que personne touche « Reprendre » : les prélèvements reprenaient sans un mot
// (24/12). Un seul e-mail par pause, dans la semaine ; rien après un arrêt ou un décès, ni pour un abonnement offert.
async function direRepriseAutomatique(d, { date, offert, montant }) {
  const maintenant = Date.now();
  const due = (c) => {
    const fin = c && c.pause && regles.enMillis(c.pause.jusqua);
    return Boolean(fin) && fin <= maintenant && fin > maintenant - 7 * JOUR_MS && !c.pause.repriseDiteLe
      && c.motif !== 'deces' && !c.resiliationLe && !c.retractation && !c.restitution && !c.dernierMois && !regles.materielOffert(c);
  };
  if (!date || !d.get('email') || !due(d.data())) return;
  const famille = d.get('fid') ? await db.doc(`families/${d.get('fid')}`).get() : null;
  const abo = famille && famille.get('abonnement');
  if (!abo || abo.statut !== 'actif' || abo.resiliationLe) return;
  const aDire = await db.runTransaction(async (tx) => {
    if (!due((await tx.get(d.ref)).data())) return false;
    tx.update(d.ref, { 'pause.repriseDiteLe': maintenant });
    return true;
  });
  if (aDire) await envoyerMail(d.get('email'), mail.reprisePrelevements({ nom: d.get('nom'), famille: famille.get('name'), prochain: { le: date, offert }, montant, auto: true }));
}

// Chaque matin : les commandes hospitalisées (ou sorties depuis moins de 40 jours, leur mois peut encore compter)
// voient leur prochain prélèvement recalculé, le mois avançant, et un mois prélevé à tort rendu.
async function pausesHospitalisation() {
  const [recentes, notees, enCours] = await Promise.all([
    db.collection('commandes').where('hospitalisationJusqua', '>=', Date.now() - 40 * JOUR_MS).get(),
    // Séjour ancien noté il y a peu : son remboursement a pu être refusé ou attendre la banque.
    db.collection('commandes').where('hospitalisationNoteeLe', '>=', Date.now() - 40 * JOUR_MS).get(),
    // Pauses notées avant le 12/11 (sans hospitalisationJusqua) : reprises ici.
    db.collection('commandes').where('pause.jusqua', '>', new Date()).get(),
  ]);
  const vues = new Map([...recentes.docs, ...notees.docs, ...enCours.docs].map((d) => [d.id, d]));
  for (const d of vues.values()) {
    if (sejourEnCours((await d.ref.get()).data())) continue;
    try {
      const suite = await ajusterPauseStripe(d.id);
      await rendreMoisHopital(d.ref, suite.finLe);
      await direRepriseAutomatique(d, suite);
    } catch (e) {
      logger.warn(`Commande ${d.id} : pause hospitalisation non recalculée (${e.message}), nouvel essai demain.`);
    }
  }
}

// ---------- Rétractation et fin de contrat ----------

// Factures payées de l'abonnement (mise en service de 60 €, mois déjà prélevés, dernier mois).
async function facturesPayees(abonnementId) {
  const { data } = await stripe().invoices.list({ subscription: abonnementId, status: 'paid', limit: 100 });
  // Dernier mois prélevé à l'arrêt (prelevementDernierMois) : facture à part, que la liste de l'abonnement ne contient pas.
  const aPart = (await db.doc(`commandes/${abonnementId}`).get()).get('dernierMois.facture');
  if (aPart && !data.some((f) => f.id === aPart)) {
    const f = await stripe().invoices.retrieve(aPart);
    if (f.status === 'paid') data.push(f);
  }
  return data.filter((f) => f.amount_paid > 0 && f.payment_intent);
}

async function montantPaye(abonnementId) {
  return (await facturesPayees(abonnementId)).reduce((t, f) => t + f.amount_paid, 0);
}

// Prélèvement contesté puis commande annulée : rendre la somme à la main la rendrait deux fois.
const DEJA_REPRIS = ['Ne rien rembourser à la main pour l\'instant : regardez d\'abord le litige dans Stripe.', 'Le client a contesté ce prélèvement : sa banque lui a déjà rendu l\'argent.'];

// Rembourse tout ce qui a été payé pour cet abonnement, moins « retenue » (éléments manquants au retour, centimes).
// Rejouable sans double remboursement ; ce qui a déjà été remboursé, ici ou à la main dans Stripe, compte comme fait.
// → total rendu au client.
async function rembourser(abonnementId, retenue = 0) {
  let total = 0;
  let aRetenir = retenue;
  let conteste = null;
  const lues = [];
  for (const f of await facturesPayees(abonnementId)) {
    const pi = await stripe().paymentIntents.retrieve(typeof f.payment_intent === 'string' ? f.payment_intent : f.payment_intent.id,
      { expand: ['latest_charge'] });
    lues.push({ f, pi, charge: pi.latest_charge && typeof pi.latest_charge === 'object' ? pi.latest_charge : null });
  }
  // Paiement contesté en dernier : ce qui est retenu l'est d'abord sur l'argent que Papote a encore.
  lues.sort((x, y) => Boolean(x.charge && x.charge.disputed) - Boolean(y.charge && y.charge.disputed));
  for (const { f, pi, charge } of lues) {
    const paye = charge ? charge.amount : f.amount_paid;
    const deja = (charge && charge.amount_refunded) || 0;
    const garde = Math.min(aRetenir, paye - deja); // un mois déjà rendu ne peut plus rien garder
    aRetenir -= garde;
    const reste = paye - garde - deja;
    total += deja;
    if (reste <= 0) continue;
    try {
      const r = await stripe().refunds.create({
        payment_intent: pi.id, amount: reste, reason: 'requested_by_customer', metadata: { commande: abonnementId, motif: 'annulation' },
      }, { idempotencyKey: `retractation-${f.id}-${deja}-${reste}` }); // deja : deux parts égales le même jour partent toutes les deux
      total += r.amount;
    } catch (e) {
      // Un paiement contesté n'empêche pas de rendre les autres ; il est signalé une fois tout le reste rendu.
      if (!gestion.repriseParLaBanque(e)) throw e;
      conteste = e;
    }
  }
  if (conteste) throw conteste;
  return total;
}

// Payé pour cet abonnement et pas encore rendu, sans les paiements repris par la banque (centimes).
async function payeNonRendu(abonnementId) {
  let total = 0;
  for (const f of await facturesPayees(abonnementId)) {
    const pi = await stripe().paymentIntents.retrieve(typeof f.payment_intent === 'string' ? f.payment_intent : f.payment_intent.id, { expand: ['latest_charge'] });
    const charge = pi.latest_charge && typeof pi.latest_charge === 'object' ? pi.latest_charge : null;
    if (!(charge && charge.disputed)) total += charge ? charge.amount - (charge.amount_refunded || 0) : f.amount_paid;
  }
  return total;
}

// Tablette prêtée, partie chez le client, abonnement de cette commande avec un arrêt prévu, retour pas commencé.
function retourAnticipePossible(c, abonnement) {
  return Boolean(c && !c.restitution && c.tablette !== 'achetee' && regles.materielParti(c)
    && abonnement && abonnement.resiliationLe && !abonnement.arretImpaye && ['actif', 'impaye', 'suspendu'].includes(abonnement.statut));
}

async function commandeDeLaFamille(fid, request) {
  const fam = await familleGeree(fid, request);
  const id = fam.abonnement && fam.abonnement.stripeSubscriptionId;
  if (!id) throw new HttpsError('failed-precondition', "Cette famille n'a pas d'abonnement.");
  const ref = db.doc(`commandes/${id}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Commande introuvable.');
  return { id, ref, snap };
}

// Depuis l'admin, l'action vise LA commande cliquée ({ commande }), jamais « l'abonnement de la famille » :
// une famille peut avoir deux commandes (deux tablettes, reprise, doublon), et l'abonnement qu'elle suit n'est
// pas forcément celui de la page ouverte (audit du 30/10 : l'arrêt de 8X9K-EB7T a arrêté EJ4N-DVBA).
// Depuis l'appli, sans { commande } : la commande de l'abonnement de la famille, comme avant.
async function commandeCiblee(request) {
  const { fid, commande } = request.data || {};
  if (commande == null || commande === '') return commandeDeLaFamille(fid, request);
  droitsAdmin.exigerDroit(request, 'familleAdmin', HttpsError);
  await verifierFiche(request, 'familleAdmin');
  if (typeof commande !== 'string' || !/^[A-Za-z0-9_-]{5,100}$/.test(commande)) throw new HttpsError('invalid-argument', 'Commande invalide.');
  const ref = db.doc(`commandes/${commande}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Commande introuvable.');
  if (fid && snap.get('fid') && snap.get('fid') !== fid) {
    throw new HttpsError('failed-precondition', 'Cette commande n\'est pas celle de cette famille : rechargez la page.');
  }
  return { id: commande, ref, snap, fid: snap.get('fid') || fid || null };
}

// Annulation dans les 30 jours : l'abonnement s'arrête tout de suite. Tablette pas encore partie :
// remboursement immédiat. Déjà partie : remboursement dès son retour (voir commandeModifiee).
exports.retracter = onCall({ secrets: [STRIPE_SECRET, MAIL_MOT_DE_PASSE, SENDCLOUD_API] }, avecHistorique('retracter', async (request) => {
  const cible = await commandeCiblee(request);
  return annulerSurDemande({ id: cible.id, ref: cible.ref, fid: cible.fid || (request.data || {}).fid });
}));

// La commande peut-elle encore être annulée (ou son annulation, restée en plan, être terminée) ?
const annulable = (c) => Boolean(c) && !c.offerte && (regles.retractationPossible(c, Date.now()) || regles.retractationARefaire(c));

// « Annuler ma commande », depuis l'appli, l'admin ou la page « Résilier mon abonnement » du site. deces : après le décès
// du proche, 60 jours pour rendre la tablette au lieu de 30.
async function annulerSurDemande({ id, ref, fid, deces = false }) {
  const dejaPaye = await montantPaye(id);
  const maintenant = Date.now();
  // Colis au point relais, « Colis déposé » pas encore touché dans l'admin : la commande est partie, on suit le retour.
  const depose = await gestion.colisDepose((await ref.get()).data());
  // La commande est notée annulée avant l'appel à Stripe (le message « abonnement supprimé » arrive en une seconde
  // et ne doit pas prélever de dernier mois), avec retractation.enCours : si Stripe ne répond pas, la même demande
  // se rejoue telle quelle au lieu d'être refusée « délai dépassé » (audit argent, 11/11, A1).
  const { partie, montant } = await db.runTransaction(async (tx) => {
    const lue = (await tx.get(ref)).data();
    const parti = depose && lue.expedition === 'a-preparer' && !lue.retractation
      ? { expedition: 'envoyee', suivi: lue.etiquettes.aller.suivi || null, envoyeeLe: Timestamp.fromMillis(maintenant) } : {};
    const c = { ...lue, ...parti };
    if (regles.retractationARefaire(c)) {
      if (regles.retractationOccupee(c, maintenant)) throw new HttpsError('already-exists', 'L\'annulation est déjà en cours, un instant.');
      tx.update(ref, { 'retractation.enCours': maintenant });
      return { partie: c.expedition !== 'annulee', montant: c.retractation.montant || dejaPaye };
    }
    if (!regles.retractationPossible(c, maintenant)) {
      throw new HttpsError('failed-precondition', 'Le délai de 30 jours pour annuler la commande est dépassé.');
    }
    // Papote l'annule au même instant dans l'admin (gestionAnnulerCommande) : c'est lui qui rembourse, un seul e-mail part.
    if (c.annulationEnCours && maintenant - c.annulationEnCours < 5 * 60 * 1000) throw new HttpsError('already-exists', 'L\'annulation est déjà en cours, un instant.');
    // Paiement SEPA pas encore confirmé : la tablette n'est pas partie non plus, rien à rendre.
    const envoyee = regles.materielParti(c);
    const retour = c.restitution || {};
    const retractation = { le: Timestamp.fromMillis(maintenant), montant: dejaPaye, enCours: maintenant };
    tx.update(ref, envoyee ? {
      ...parti,
      retractation,
      remboursement: { statut: 'au-retour', montant: dejaPaye },
      // Arrêtée avant par Papote : tablette déjà reçue, rien à redemander ; retour commencé, son QR code reste le bon.
      ...(retour.recueLe || retour.statut === 'rendue' ? {} : retour.statut === 'attendue' ? {
        'restitution.motif': 'retractation', 'restitution.anticipe': FieldValue.delete(),
        'restitution.avant': versTimestamp(Math.max(regles.enMillis(retour.avant) || 0, regles.limiteRestitution(maintenant, { deces }))),
      } : champsDebutRestitution(c, { statut: 'attendue', motif: 'retractation', avant: versTimestamp(regles.limiteRestitution(maintenant, { deces })) })),
    } : {
      retractation,
      expedition: 'annulee',
      remboursement: { statut: 'en-cours', montant: dejaPaye },
    });
    return { partie: envoyee, montant: dejaPaye };
  });
  try {
    const abo = await stripe().subscriptions.retrieve(id);
    if (abo.status !== 'canceled') await stripe().subscriptions.cancel(id, { prorate: false, invoice_now: false });
  } catch (e) {
    // Stripe injoignable : le verrou est levé tout de suite, « Annuler » peut être retouché.
    await ref.update({ 'retractation.enCours': 0 }).catch(() => null);
    logger.error(`Commande ${id} : annulation, abonnement Stripe non arrêté`, e.message);
    throw new HttpsError('unavailable', 'L\'annulation n\'a pas pu se terminer. Réessayez dans un instant : rien ne sera prélevé ni remboursé deux fois.');
  }
  // Un mois refusé par la banque avant l'annulation n'est plus dû : sinon l'appli le montrait « à payer » et refusait une reprise.
  try {
    for (const f of (await require('./regler').trier(stripe(), id)).aPayer) {
      if (f.billing_reason === 'subscription_cycle') await stripe().invoices.voidInvoice(f.id);
    }
  } catch (e) {
    logger.error(`Commande ${id} : annulée, facture ouverte pas annulée chez Stripe`, e.message);
  }
  // La famille suit aussi par le message « abonnement supprimé » de Stripe : un raté ici n'arrête pas le remboursement.
  if (fid) await appliquer(fid, id).catch((e) => logger.error(`Commande ${id} : annulée, famille ${fid} pas remise à jour`, e.message));
  if (partie) {
    await ref.update({ 'retractation.enCours': FieldValue.delete() });
    if (depose) await gestion.tabletteDeposee(id, maintenant).catch((e) => logger.error(`Commande ${id} : tablette partie, stock pas à jour`, e.message));
    // Tablette déjà revenue : rendu tout de suite (sinon repris dans l'heure, reprendreCeQuiEstEnPlan).
    const apres = await ref.get();
    if (apres.get('restitution.statut') === 'rendue') {
      await finirRetour(apres).catch((e) => logger.error(`Commande ${id} : remboursement repris plus tard`, e.message));
      if ((await ref.get()).get('remboursement.statut') === 'fait') return { ok: true, remboursement: 'fait', montant };
    }
    return { ok: true, remboursement: 'au-retour', montant };
  }

  // retractation.enCours reste jusqu'au remboursement noté, fait ou refusé : coupée avant, l'annulation se rejoue
  // (« Annuler » retouché, ou reprendreCeQuiEstEnPlan à l'heure suivante) sans rembourser deux fois.
  let c;
  try {
    // Tablette déjà choisie pour cette commande dans l'admin (« Préparer l'envoi ») : de nouveau libre,
    // comme pour une annulation faite par l'admin (gestionAnnulerCommande).
    const tablettes = await db.collection('stock').where('commande', '==', id).get();
    await Promise.all(tablettes.docs.filter((t) => ['en-stock', 'preparee'].includes(t.get('etat'))).map((t) => t.ref.update({
      commande: null, majLe: FieldValue.serverTimestamp(),
      historique: FieldValue.arrayUnion({ le: maintenant, etat: t.get('etat'), par: 'client', commande: null, motif: 'commande annulée par le client' }),
    })));
    c = (await ref.get()).data();
  } catch (e) {
    await ref.update({ 'retractation.enCours': 0 }).catch(() => null);
    logger.error(`Commande ${id} : annulation interrompue avant le remboursement`, e.message);
    throw new HttpsError('unavailable', 'L\'annulation n\'a pas pu se terminer. Réessayez dans un instant : rien ne sera prélevé ni remboursé deux fois.');
  }
  await gestion.annulerEtiquetteAller(ref, 'commande annulée par le client');
  try {
    const rembourse = await rembourser(id);
    await ref.update({ remboursement: { statut: 'fait', montant: rembourse, le: FieldValue.serverTimestamp() }, 'retractation.enCours': FieldValue.delete() });
    const envois = [envoyerMail(EMAIL_PAPOTE, mail.annulationAvantEnvoi({
      nom: c.nom, email: c.email, code: c.code ? regles.afficherCode(c.code) : null, commande: id,
    }))];
    if (c.email) envois.push(envoyerMail(c.email, mail.commandeAnnulee({ nom: c.nom, rembourse })));
    (await Promise.allSettled(envois)).filter((r) => r.status === 'rejected')
      .forEach((r) => logger.error(`Commande ${id} : e-mail d'annulation non parti`, r.reason));
    return { ok: true, remboursement: 'fait', montant: rembourse };
  } catch (e) {
    // Stripe en panne un instant : repris tout seul dans l'heure (reprendreCeQuiEstEnPlan), rien à faire à la main.
    if (gestion.stripeSansReponse(e)) {
      await ref.update({ 'retractation.enCours': 0 }).catch(() => null);
      logger.error(`Commande ${id} : annulée, remboursement repris plus tard`, e.message);
      throw new HttpsError('unavailable', 'La commande est annulée. Le remboursement partira tout seul, sans rien faire de plus.');
    }
    logger.error(`Commande ${id} : remboursement refusé`, e.message);
    await ref.update({ 'remboursement.statut': 'echec', 'remboursement.erreur': e.message, 'retractation.enCours': FieldValue.delete() });
    // Papote est prévenu (audit argent, 11/11, A2) : le client vient de lire « nous le faisons à la main ».
    await prevenirPapote(`Remboursement à faire à la main : ${c.nom || c.email || id}`, await ref.get(),
      gestion.repriseParLaBanque(e) ? DEJA_REPRIS : [`Rembourser ${mail.euros(montant)} depuis Stripe.`, `La commande est annulée (avant l'envoi), mais Stripe a refusé le remboursement (${e.message}).`]);
    throw new HttpsError('internal', 'La commande est annulée, mais le remboursement a échoué : nous le faisons à la main.');
  }
}

// Chaque heure (avec finDeGrace) : ce qu'une coupure a laissé en plan entre la base et Stripe est terminé tout seul.
// Tout est rejouable : l'arrêt et le remboursement déjà faits chez Stripe ne se refont pas.
async function reprendreCeQuiEstEnPlan() {
  const maintenant = Date.now();
  // Annulations commencées, pas finies (annulerSurDemande).
  for (const d of (await db.collection('commandes').where('retractation.enCours', '>=', 0).get()).docs) {
    if (regles.retractationOccupee(d.data(), maintenant)) continue;
    logger.warn(`Commande ${d.id} : annulation restée en plan, reprise.`);
    await annulerSurDemande({ id: d.id, ref: d.ref, fid: d.get('fid') || null })
      .catch((e) => logger.error(`Commande ${d.id} : annulation toujours en plan`, e.message));
  }
  // Tablette revenue, remboursement jamais parti (suiviRetour coupé au milieu).
  for (const d of (await db.collection('commandes').where('remboursement.statut', '==', 'au-retour').get()).docs) {
    if (d.get('restitution.statut') !== 'rendue' || casse.attendAnnonce(d.data()) || maintenant - (d.get('restitution.recueLe') || 0) < 30 * 60 * 1000) continue;
    logger.warn(`Commande ${d.id} : tablette revenue, remboursement resté en plan, repris.`);
    await finirRetour(d).catch((e) => logger.error(`Commande ${d.id} : remboursement au retour toujours en plan`, e.message));
  }
  // Contrôle des doublons raté au paiement (Stripe ne répondait pas).
  for (const d of (await db.collection('commandes').where('doublonAVerifier', '>', '').get()).docs) {
    try {
      await verifierDoublon(d.ref, await stripe().checkout.sessions.retrieve(d.get('doublonAVerifier')), d.get('email') || null);
      await d.ref.update({ doublonAVerifier: FieldValue.delete() });
    } catch (e) {
      logger.warn(`Commande ${d.id} : doublon toujours pas vérifié`, e.message);
    }
  }
  // Pareil pour le contrôle du paiement (fausses-commandes.js).
  for (const d of (await db.collection('commandes').where('risqueAVerifier', '>', '').get()).docs) {
    try {
      await verifierRisque(d.ref, await stripe().checkout.sessions.retrieve(d.get('risqueAVerifier')));
      await d.ref.update({ risqueAVerifier: FieldValue.delete() });
    } catch (e) {
      logger.warn(`Commande ${d.id} : paiement toujours pas vérifié`, e.message);
    }
  }
}

// Hospitalisation en cours : date du premier prélèvement qui ne sera pas offert, sans appel à Stripe (fin de période notée
// sur la famille). null hors pause, sans date, ou pour un abonnement offert.
async function prochainPendantPause(c) {
  if (!c.pause || !c.fid || !(regles.enMillis(c.pause.jusqua) > Date.now()) || regles.materielOffert(c)) return null;
  const fin = (await db.doc(`families/${c.fid}`).get()).get('abonnement.finPeriode');
  const p = regles.prelevementsHospitalisation(c, regles.enMillis(fin)).find((x) => !x.offert && x.le > Date.now());
  return p ? p.le : null;
}

// Ce que l'appli affiche dans Abonnement : annulation possible, tablette à rendre, remboursement.
// Ce que la famille a déjà demandé : { qr, bon }, l'un, l'autre ou les deux (Tanguy, 29/12).
function retourPret(r) {
  const prets = [r, r.autre].filter((x) => x && x.etiquette);
  const avecQr = prets.find((x) => x.qr);
  const papier = prets.find((x) => !x.qr);
  return { qr: avecQr ? avecQr.qr : null, bon: papier ? papier.etiquette : null };
}

exports.finDeContrat = onCall({ secrets: [STRIPE_SECRET] }, async (request) => {
  const { id, snap } = await commandeDeLaFamille((request.data || {}).fid, request);
  const c = snap.data();
  const ms = (t) => (t && typeof t.toMillis === 'function' ? t.toMillis() : null);
  // Annulation restée en plan (Stripe injoignable, A1) : le bouton reste, la demande se rejoue.
  const possible = annulable(c);
  const r = c.restitution;
  return {
    retractation: possible ? {
      jusqua: c.expedition === 'a-preparer' ? null : regles.limiteRetractation(ms(c.creeLe), ms(c.envoyeeLe), regles.receptionDe(c)),
      montant: await montantPaye(id),
    } : null,
    // Colis reçu, mais ce qui manquait n'a pas pu être prélevé : plus rien à renvoyer, une somme à régler. Un statut à
    // part : une ancienne appli n'affiche rien, au lieu de redemander la tablette.
    restitution: r && r.statut === 'echec' && r.recueLe ? {
      statut: 'reste-du', resteDu: Math.max(0, (r.montant || 0) - (r.retenue || 0)),
      manquants: (r.manquants || []).map((m) => regles.NOMS_MATERIEL[m] || m),
    } : r ? {
      statut: r.statut, avant: ms(r.avant), etiquette: r.etiquette || null, qr: r.qr || null, ...retourPret(r),
      // Matériel non rendu prélevé : remboursé si la tablette revient ou si l'abonnement reprend (A5, A6).
      ...(r.statut === 'facturee' ? { preleve: regles.penaliteRestitution(c) } : {}),
    } : null,
    // Arrêt prévu : la famille peut renvoyer la tablette sans attendre la date d'arrêt (Tanguy, 30/10).
    retourAnticipe: !r && retourAnticipePossible(c, (await db.doc(`families/${c.fid}`).get()).get('abonnement')),
    remboursement: c.remboursement ? { statut: c.remboursement.statut, montant: c.remboursement.montant || 0 } : null,
    // Retard de paiement : la somme due et depuis quand (carte de l'accueil et de Réglages, Tanguy, 29/12).
    retard: ['impaye', 'suspendu'].includes((await db.doc(`families/${c.fid}`).get()).get('abonnement.statut'))
      ? await require('./regler').du(stripe(), id).catch((e) => { logger.warn(`Commande ${id} : somme due illisible`, e.message); return null; }) : null,
    // Pause hospitalisation en cours : l'appli le dit à la place de « Prochain prélèvement le … » (2e passe, 09/12).
    pause: c.pause && ms(c.pause.jusqua) > Date.now() ? ms(c.pause.jusqua) : null,
    // Le premier prélèvement qui aura vraiment lieu (la même règle des 2 semaines que l'e-mail), null si inconnu.
    pauseProchain: await prochainPendantPause(c),
    // Sans adresse utilisable, l'appli la demande avant de créer le QR code.
    adresse: Boolean(sendcloud.adresseRetour(c)),
  };
});

// « Je renvoie la tablette » : le QR code de retour (sans impression) n'est créé qu'au moment où la famille
// est prête à déposer le colis, pour ne pas payer d'étiquette pour une tablette jamais rendue (Tanguy, 28/10).
// Déjà créé : on renvoie le même. L'e-mail avec le QR code part avec commandeModifiee (suiviRetour).
// forme : 'qr' ou 'bon' (à imprimer), au choix de la famille (Tanguy, 29/12 : « ou un bon de retour imprimé, pas qu'un QR
// code, ça peut perdre les gens »), et les deux s'il veut. Sans forme (ancienne appli) : ce qui existe, sinon le QR code.
// { fid, adresse?, forme? } : adresse { rue, cp, ville } donnée dans l'appli quand la commande n'en a pas d'utilisable
// (tablette remise en main propre, jumelée sans livraison…) : Mondial Relay reste toujours possible (Tanguy, 31/10).
// La main propre n'est jamais proposée à la famille : seul Papote la note, dans l'admin (gestionCommande).
exports.renvoyerTablette = onCall({ secrets: [SENDCLOUD_API, MAIL_MOT_DE_PASSE], timeoutSeconds: 120 }, async (request) => {
  const { id, ref, snap } = await commandeDeLaFamille((request.data || {}).fid, request);
  const c = snap.data();
  const { adresse } = request.data || {};
  const forme = ['qr', 'bon'].includes((request.data || {}).forme) ? request.data.forme : null;
  const nouvelleAdresse = adresse == null ? null : adresseDonnee(adresse);
  let r = c.restitution;
  // Arrêt prévu, retour avant la date d'arrêt : le retour commence maintenant, avec la même date limite
  // qu'à l'arrêt. mailLe : pas de mode d'emploi en plus, l'e-mail du QR code suffit.
  if (!r && retourAnticipePossible(c, (await db.doc(`families/${c.fid}`).get()).get('abonnement'))) {
    const fin = (await db.doc(`families/${c.fid}`).get()).get('abonnement.resiliationLe').toMillis();
    r = { statut: 'attendue', avant: versTimestamp(regles.limiteRestitution(fin, { deces: c.motif === 'deces' })), anticipe: true, mailLe: Timestamp.now() };
    await ref.update(champsDebutRestitution(c, r));
  }
  // Matériel non rendu déjà prélevé (« facturee ») : le QR code reste possible, les 200 € sont remboursés à réception
  // (Tanguy, 12/11, A6 ; tabletteRendue).
  if (!chezLeProche(r)) throw new HttpsError('failed-precondition', "Il n'y a pas de tablette à nous renvoyer.");
  // Un lien collé à la main par Papote (sans colis Sendcloud) : c'est lui, rien de plus à créer.
  const colis = ((c.etiquettes || {}).retour || {}).colis;
  const pret = !r.etiquette ? null : !colis || !forme ? r : [r, r.autre].find((x) => x && x.etiquette && forme === (x.qr ? 'qr' : 'bon'));
  if (pret) return { etiquette: pret.etiquette, qr: pret.qr || null };
  if (nouvelleAdresse) await ref.update({ retourAdresse: nouvelleAdresse });
  else if (!sendcloud.adresseRetour(c)) {
    throw new HttpsError('failed-precondition', 'Indiquez votre adresse : Mondial Relay en a besoin pour créer le QR code de retour.', { adresse: true });
  }
  // Un seul QR à la fois, même si le bouton est touché deux fois.
  const maintenant = Date.now();
  await db.runTransaction(async (tx) => {
    const demande = (await tx.get(ref)).get('restitution.qrDemandeLe');
    if (demande && maintenant - demande < 2 * 60e3) throw new HttpsError('already-exists', forme === 'bon' ? 'Le bon de retour est en cours de création, un instant.' : 'Le QR code est en cours de création, un instant.');
    tx.update(ref, { 'restitution.qrDemandeLe': maintenant });
  });
  try {
    const e = await gestion.etiquetteRetourClient(id, request.auth.token.email || request.auth.uid, { bon: forme === 'bon' });
    await ref.update({ 'restitution.qrDemandeLe': FieldValue.delete() });
    return { etiquette: e.url, qr: e.qr || null };
  } catch (e) {
    await ref.update({ 'restitution.qrDemandeLe': FieldValue.delete() });
    if (e instanceof HttpsError && /déjà déposé/.test(e.message)) throw e;
    // Adresse de Papote ou du client manquante, panne Sendcloud : Papote le voit dans les journaux.
    logger.error(`Commande ${id} : ${forme === 'bon' ? 'bon' : 'QR code'} de retour non créé`, e.message);
    // Adresse refusée par Mondial Relay : la famille peut en redonner une.
    if (/pas d'adresse/.test(e.message)) {
      throw new HttpsError('failed-precondition', 'Indiquez votre adresse : Mondial Relay en a besoin pour créer le QR code de retour.', { adresse: true });
    }
    throw new HttpsError('internal', `${forme === 'bon' ? 'Le bon de retour' : 'Le QR code'} n'a pas pu être créé. Réessayez dans un instant, ou écrivez-nous à contact@mapapote.fr : nous vous l'envoyons.`);
  }
});

// Adresse du client pour le QR code de retour (France) : { rue, cp, ville } vérifiés, sinon un message clair.
function adresseDonnee(a) {
  const texte = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
  const rue = texte(a && a.rue, 100);
  const cp = texte(a && a.cp, 5);
  const ville = texte(a && a.ville, 60);
  if (rue.length < 3) throw new HttpsError('invalid-argument', 'Indiquez le numéro et la rue.');
  if (!/^\d{5}$/.test(cp)) throw new HttpsError('invalid-argument', 'Le code postal a 5 chiffres.');
  if (ville.length < 2) throw new HttpsError('invalid-argument', 'Indiquez la ville.');
  return { rue, cp, ville };
}

// Code de commande d'un abonnement : créé une seule fois, à la première demande.
// Famille préparée à la commande : lien qui ouvre l'appli avec le code famille (e-mail de commande, bouton de la
// page « Merci »). Il fait entrer celui qui a payé même s'il se connecte avec une autre adresse (audit A40, 12/11).
// L'adresse de la commande voyage dans le lien : la page de connexion l'a déjà remplie (Tanguy, 09/12).
async function lienFamille(commande) {
  if (!commande || !commande.famillePreparee || !commande.fid) return null;
  const fam = (await db.doc(`families/${commande.fid}`).get()).data();
  if (!fam || !fam.code) return null;
  const email = emailValide(commande.email);
  return `${APPLI_FAMILLE}?code=${regles.afficherCode(fam.code)}${email ? `&email=${encodeURIComponent(email)}` : ''}`;
}

// Bouton des e-mails envoyés à celui qui a payé (Tanguy, 09/12 : ses invités étaient connectés d'un toucher, pas lui) :
// il connecte directement, comme le bouton de l'invitation (inviterParEmail). Lien de connexion à usage unique et de
// courte durée, fabriqué à l'envoi de chaque e-mail ; trop vieux ou déjà utilisé, l'appli montre la connexion,
// l'adresse déjà remplie. Fabrication impossible : le lien simple, comme avant. null sans famille préparée.
async function lienDirectPayeur(commande) {
  const lien = await lienFamille(commande);
  const email = commande && emailValide(commande.email);
  if (!lien || !email) return lien;
  try {
    return await require('./connexion').lienEnvoye({ db, auth: admin.auth(), logger }, email, `${lien}&lien=1`);
  } catch (e) {
    logger.warn('Lien direct du payeur impossible, lien simple envoyé', e.message);
    return lien;
  }
}

async function codeDe(abonnementId) {
  const ref = db.doc(`commandes/${abonnementId}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists && snap.get('code')) return snap.get('code');
    let code;
    do {
      code = regles.nouveauCode();
    } while (!(await tx.get(db.collection('commandes').where('code', '==', code).limit(1))).empty);
    tx.set(ref, { code }, { merge: true });
    return code;
  });
}

// Ce que la page « Merci » dit du code promo : { regle, ensuite, offert }, ou rien sans code.
async function promoPourMerci(session, commande) {
  if (!(session.total_details && session.total_details.amount_discount)) return {};
  // Le message de Stripe n'est parfois pas encore arrivé quand la page s'ouvre : le code est alors lu chez Stripe.
  const promo = (commande && commande.codePromo) || await codePromoDe(session)
    .catch((e) => { logger.warn('Page Merci : code promo illisible', e.message); return null; });
  // Code illisible : aucun prix affirmé, l'e-mail de confirmation le dira.
  return { promo: promo ? mail.textesCodePromo(promo, session.amount_total, (session.metadata || {}).formule, session.created * 1000)
    : { regle: null, ensuite: 'le détail est dans votre e-mail de confirmation', offert: false } };
}

exports.codeCommande = onRequest({ secrets: [STRIPE_SECRET], cors: true }, async (req, res) => {
  const session = String(req.query.session || '');
  if (!/^cs_[A-Za-z0-9_]+$/.test(session)) {
    res.status(400).json({ erreur: 'Paiement inconnu' });
    return;
  }
  try {
    const s = await stripe().checkout.sessions.retrieve(session);
    if (s.status !== 'complete' || !s.subscription) {
      res.status(404).json({ erreur: 'Paiement inconnu' });
      return;
    }
    // Récapitulatif à imprimer sur merci.html (seul celui qui a payé connaît l'identifiant du paiement).
    const meta = s.metadata || {};
    const details = s.customer_details || {};
    const commande = (await db.doc(`commandes/${s.subscription}`).get()).data();
    // L'abonnement est passé à un autre payeur depuis : cette page était celle du premier, elle n'a plus rien à donner.
    if (commande && (commande.payeurs || []).some((p) => p && p.avant && 'code' in p.avant)) {
      res.status(404).json({ erreur: 'Paiement inconnu' });
      return;
    }
    // Prélèvement SEPA : la banque répond quelques jours après. D'ici là rien n'est payé et la famille n'existe pas encore :
    // la page « Merci » le dit, au lieu d'envoyer dans l'appli (31/12). Commande annulée depuis : elle le dit aussi.
    const etat = commande && commande.expedition === 'annulee' ? (commande.annulation === 'sepa-refuse' ? 'refusee' : 'annulee')
      : s.payment_status === 'unpaid' ? 'attente' : 'payee';
    let famille = etat === 'payee' ? await lienFamille(commande).catch(() => null) : null;
    // Celui qui vient de payer entre sans se connecter (connexion.js, billet de la page « Merci »).
    if (famille) {
      const billet = await require('./connexion').donnerBillet({ db, auth: admin.auth(), logger },
        { commandeId: s.subscription, commande, payeLe: s.created * 1000 });
      if (billet) famille += `&billet=${encodeURIComponent(billet)}`;
    }
    res.json({
      code: regles.afficherCode(await codeDe(s.subscription)),
      date: s.created,
      nom: details.name || null,
      email: details.email || s.customer_email || null,
      formule: meta.formule || null,
      payeCentimes: s.amount_total,
      etat,
      // Code promo : les mêmes mots que l'e-mail de confirmation. Avant (31/12), la page annonçait « 29,90 € par mois » à
      // quelqu'un dont le code rend tout gratuit.
      ...(await promoPourMerci(s, commande)),
      relais: livraison.relaisDepuisMeta(meta),
      // null tant que le paiement n'a pas encore créé la famille : la page redemande quelques secondes plus tard.
      famille,
    });
  } catch (e) {
    logger.warn('codeCommande', e.message);
    // Stripe ou la base coupés un instant : 503, la page « Merci » redemande. Avant (01/01), elle lisait « inconnu » et
    // n'affichait ni code, ni récapitulatif, ni entrée directe dans l'appli.
    const inconnu = e.statusCode === 404 || e.code === 'resource_missing';
    res.status(inconnu ? 404 : 503).json({ erreur: inconnu ? 'Paiement inconnu' : 'Réessayez dans un instant' });
  }
});

exports.rattacherCommande = onCall({ secrets: [STRIPE_SECRET, MAIL_MOT_DE_PASSE] }, async (request) => {
  const { uid, email } = compteVerifie(request);
  const { fid, code: saisie } = request.data || {};
  // Compte ouvert par le billet de la page « Merci » (connexion.js) : le paiement ne prouve pas la boîte e-mail. Sans
  // ce garde-fou, quelqu'un qui avait commandé avec l'adresse d'un autre pouvait rattacher à SA famille une commande
  // en attente de cette personne (passe sécurité 10/12). Le numéro de commande, lui, se tape à la main.
  if (!saisie && request.auth.token.billet === true) {
    throw new HttpsError('failed-precondition', 'Tapez le numéro de la commande (XXXX-XXXX), il est dans l\'e-mail de confirmation.');
  }
  const fam = await familleDuResponsable(fid, uid);
  if (fam.abonnement && ['actif', 'impaye', 'offert'].includes(fam.abonnement.statut)) {
    throw new HttpsError('failed-precondition', 'Cette famille a déjà un abonnement.');
  }
  let commandes;
  if (saisie) {
    const code = regles.normaliserCode(saisie);
    if (!code) throw new HttpsError('invalid-argument', 'Ce code de commande ne ressemble pas à XXXX-XXXX.');
    commandes = await db.collection('commandes').where('code', '==', code).where('fid', '==', null).get();
    if (commandes.empty) throw new HttpsError('not-found', 'Aucune commande en attente avec ce code.');
  } else {
    commandes = await db.collection('commandes')
      .where('email', '==', email).where('fid', '==', null).get();
    if (commandes.empty) {
      throw new HttpsError('not-found', `Aucune commande en attente pour ${email}.`);
    }
  }
  const plusRecente = commandes.docs
    .sort((a, b) => (b.get('creeLe')?.toMillis() || 0) - (a.get('creeLe')?.toMillis() || 0))[0];
  await appliquer(fid, plusRecente.id);
  return { ok: true };
});

// ---------- Stripe ----------

// 512 Mo : elle lit les cartes 4G pour noter la carte SIM à mettre (voir « couverture »).
exports.stripeWebhook = onRequest(
  { secrets: [STRIPE_SECRET, STRIPE_WEBHOOK_SECRET, MAIL_MOT_DE_PASSE], memory: '512MiB' },
  async (req, res) => {
    let event;
    try {
      event = stripe().webhooks.constructEvent(
        req.rawBody, req.get('stripe-signature'), STRIPE_WEBHOOK_SECRET.value());
    } catch (e) {
      logger.warn('Signature Stripe refusée', e.message);
      // Seulement un message qui se présente comme Stripe : un robot qui passe n'est pas une panne. Le 28/12, trois ont été
      // refusés et personne ne l'a su.
      if (req.get('stripe-signature') && /^Stripe\//.test(req.get('user-agent') || '')) {
        const cause = servicesExternes.origineStripe(req.rawBody, STRIPE_SECRET.value());
        logger.warn(`Message de Stripe refusé : ${cause}`);
        await servicesExternes.noter(db, { 'stripe-signature': { ok: false, cause } });
      }
      res.status(400).send('Signature invalide');
      return;
    }

    // Chaque événement n'est traité qu'une fois (interne/stripe/evenements/{id}) : Stripe renvoie un événement
    // tant qu'il n'a pas eu de réponse à temps, et parfois après l'avoir eue. Un traitement encore en cours
    // (moins de 2 minutes) renvoie une erreur : Stripe réessaiera plus tard.
    const marque = db.doc(`interne/stripe/evenements/${event.id}`);
    try {
      await marque.create({ type: event.type, recuLe: FieldValue.serverTimestamp(), fini: false });
    } catch (e) {
      if (e.code !== 6 && !/already exists/i.test(e.message || '')) throw e;
      const m = await marque.get();
      if (m.get('fini')) { res.json({ recu: true, deja: true }); return; }
      const recuLe = m.get('recuLe');
      if (recuLe && Date.now() - recuLe.toMillis() < 2 * 60 * 1000) { res.status(500).send('Déjà en cours'); return; }
      await marque.set({ recuLe: FieldValue.serverTimestamp() }, { merge: true });
    }

    try {
      if (event.type === 'checkout.session.completed' && event.data.object.mode === 'setup') {
        if ((event.data.object.metadata || {}).payeur === '1') await payeurEnregistre(event.data.object);
        else if ((event.data.object.metadata || {}).regler === '1') await reglementEnregistre(event.data.object);
        else await sepaEnregistre(event.data.object);
      } else if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
        await paiementTermine(event.data.object);
      } else if (event.type === 'checkout.session.async_payment_failed') {
        await paiementSepaRefuse(event.data.object);
      } else if (event.type === 'checkout.session.expired') {
        await stock.liberer(db, (event.data.object.metadata || {}).reservation);
      } else if (event.type.startsWith('customer.subscription.')) {
        await abonnementModifie(event.data.object);
      } else if (['invoice.paid', 'invoice.payment_failed', 'payment_intent.payment_failed'].includes(event.type)) {
        await paiementAPart(event.type, event.data.object);
        if (event.type === 'invoice.payment_failed') await moisRefuseApresLaFin(event.data.object);
        if (event.type === 'invoice.paid') {
          await moisPayeApresAnnulation(event.data.object);
          await noterMoyenPaiement(event.data.object);
          await noterAncienneCarte(event.data.object);
          await retardRegle(event.data.object);
          await verifierJoursDePause(event.data.object);
        }
      } else if (event.type === 'invoice.created') {
        const f = event.data.object;
        const id = abonnementDe(f);
        if (id && f.billing_reason === 'subscription_cycle') await retirerJoursDePause(f.id, id);
      } else if (event.type === 'charge.dispute.created' || event.type === 'charge.dispute.closed') {
        await contestation(event.data.object);
      } else if (event.type === 'radar.early_fraud_warning.created') {
        await fraudeSignalee(event.data.object);
      } else if (event.type === 'refund.failed') {
        await remboursementRefuse(event.data.object);
      }
      await marque.set({ fini: true, finiLe: FieldValue.serverTimestamp() }, { merge: true });
      await servicesExternes.noter(db, { 'stripe-signature': { ok: true }, 'stripe-traitement': { ok: true, id: event.id } });
      res.json({ recu: true });
    } catch (e) {
      // Stripe renverra l'événement plus tard.
      await servicesExternes.noter(db, { 'stripe-signature': { ok: true }, 'stripe-traitement': { ok: false, id: event.id, cause: event.type } });
      logger.error(`Événement ${event.type} ${event.id}`, e);
      res.status(500).send('Erreur');
    }
  });

// Premier prélèvement plus loin qu'un mois (délai de livraison + 30 jours) : Stripe ne l'accepte pas sur la page de
// paiement (ancrePaiement), on le pose donc dès le paiement reçu. Rien si l'abonnement a déjà une date égale ou plus
// tardive (message reçu deux fois, date déjà recalée à l'envoi).
async function premierPrelevementVoulu(abonnementId, premierSecondes) {
  const voulu = Number(premierSecondes) * 1000;
  if (!Number.isFinite(voulu) || voulu <= Date.now() + 60 * 60 * 1000) return;
  try {
    const abo = await stripe().subscriptions.retrieve(abonnementId);
    const actuel = regles.premierPrelevementDe(abo, Date.now());
    if (!actuel || actuel >= voulu - 60 * 60 * 1000) return;
    await stripe().subscriptions.update(abonnementId, { trial_end: Math.ceil(voulu / 1000), proration_behavior: 'none' });
  } catch (e) {
    logger.error(`Abonnement ${abonnementId} : premier prélèvement non posé`, e.message);
  }
}

// Prélèvement SEPA : la page de paiement se termine avant que la banque confirme (quelques jours).
// La commande attend en « paiement-en-attente » (tablette déjà comptée dans le stock), puis passe
// « a-preparer » avec async_payment_succeeded ; les e-mails de confirmation partent à ce moment.
async function paiementTermine(session) {
  if (!session.subscription) return;
  await premierPrelevementVoulu(session.subscription, (session.metadata || {}).premier);
  const paye = session.payment_status !== 'unpaid';
  const details = session.customer_details || {};
  const adresse = (session.collected_information && session.collected_information.shipping_details)
    || session.shipping_details || null;
  const email = (details.email || session.customer_email || '').toLowerCase();
  const meta = session.metadata || {};
  const ref = db.doc(`commandes/${session.subscription}`);
  const existante = await ref.get();
  // La commande peut déjà exister avec son seul code, si merci.html l'a demandé avant ce message.
  if (!existante.exists || !existante.get('email')) {
    await ref.set({
      email,
      nom: details.name || null,
      telephone: details.phone || null,
      // Nom et adresse de facturation donnés à la commande : gardés même si un autre reprend le paiement (payeur.js).
      facturation: details.address ? { nom: details.name || null, adresse: details.address } : null,
      formule: meta.formule || null,
      ...(regles.payeurAnnonce(meta.paie) ? { paie: meta.paie } : {}),
      tablette: meta.tablette || null,
      ...(Number(meta.bareme) ? { bareme: Number(meta.bareme) } : {}),
      livraison: livraison.relaisDepuisMeta(meta)
        || (adresse ? { nom: adresse.name || null, adresse: adresse.address || null } : null),
      // Adresse du proche, où la couverture 4G a été vérifiée avant le paiement, avec le niveau de
      // Bouygues et de Free et la carte SIM à mettre (Tanguy, 29/12).
      proche: couverture.avecReseaux(couverture.procheDepuisMeta(meta)),
      // Tablette à préparer et envoyer par Tanguy (« envoyee » une fois partie).
      expedition: paye ? 'a-preparer' : 'paiement-en-attente',
      // Abonnement pris dans l'appli avec la tablette déjà chez le proche : rien à envoyer, reçue aujourd'hui.
      ...(meta.dejaInstallee === '1' ? {
        expedition: 'envoyee', envoyeeLe: FieldValue.serverTimestamp(),
        preparation: { recuLe: Date.now(), recuPar: 'déjà installée' },
      } : {}),
      // Reprise d'un abonnement résilié (C3) : pas de mise en service, pas de délai pour changer d'avis.
      ...(meta.reprise === '1' ? { reprise: true } : {}),
      delai: meta.delai || null,
      ...(meta.demande ? { demande: meta.demande } : {}),
      // Réglé sur la page de paiement (centimes) : 6000 d'habitude, moins avec un code promo, 0 pour une reprise.
      payeAujourdhui: typeof session.amount_total === 'number' ? session.amount_total : null,
      stripeCustomerId: session.customer,
      // Payée avec la clé réelle de Stripe (pas une commande d'essai) : les outils qui vident la base refusent de
      // tourner dès qu'une telle commande existe (outils/admin/commandes-reelles.js, audit du 12/11 N4).
      livemode: session.livemode === true,
      fid: (existante.exists && existante.get('fid')) || null,
      creeLe: FieldValue.serverTimestamp(),
    }, { merge: true });
  }
  // Code promo tapé sur la page Stripe : noté pour l'admin et les e-mails (rien de bloquant s'il est illisible).
  const promo = await codePromoDe(session).catch((e) => { logger.warn(`Commande ${ref.id} : code promo illisible`, e.message); return null; });
  if (promo) await ref.update({ codePromo: promo });
  // La commande « à préparer » compte désormais à la place de la réservation.
  await stock.liberer(db, meta.reservation);
  // Case « nouvelles de Papote par e-mail » cochée sur commande.html, lue par l'onglet Clients.
  if (meta.accord === '1') await ref.update({ marketing: true });
  // Panier de cette personne : payé, plus de relance.
  if (email) await db.doc(`paniers/${cleContact(email)}`).update({ payeLe: FieldValue.serverTimestamp() }).catch(() => null);
  // Le code figure aussi sur les factures Stripe du client.
  const code = regles.afficherCode(await codeDe(session.subscription));
  await stripe().customers.update(session.customer, {
    invoice_settings: { custom_fields: [{ name: 'Code de commande Papote', value: code }] },
  });
  await verifierDoublon(ref, session, email).catch(async (e) => {
    logger.warn(`Commande ${ref.id} : doublon non vérifié, nouvel essai dans l'heure`, e.message);
    await ref.update({ doublonAVerifier: session.id });
  });
  if (!paye) {
    await prevenirPrelevementsEnAttente().catch((e) => logger.warn('Prélèvements en attente non comptés', e.message));
    await direCommandeRecue(ref, email, code);
    return;
  }
  await verifierRisque(ref, session).catch(async (e) => {
    logger.warn(`Commande ${ref.id} : paiement non vérifié, nouvel essai dans l'heure`, e.message);
    await ref.update({ risqueAVerifier: session.id });
  });
  // Commande annulée pendant que la banque confirmait le prélèvement SEPA : remboursée, pas confirmée.
  // Relue maintenant : annulée pendant les quelques secondes de ce traitement, elle repartait « à préparer » (01/01).
  const actuelle = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.get('expedition') === 'paiement-en-attente' && meta.dejaInstallee !== '1') tx.update(ref, { expedition: 'a-preparer', paiementConfirmeLe: FieldValue.serverTimestamp() });
    return snap;
  });
  if (actuelle.get('expedition') === 'annulee') {
    await paiementApresAnnulation(ref, actuelle);
    return;
  }
  // Commande du site : sa famille est préparée tout de suite (plus de recherche par l'e-mail du client, A14-1).
  const fid = meta.fid || (existante.exists && existante.get('fid')) || await famillePreparee.creer(ref, meta);
  if (fid) await appliquer(fid, session.subscription);
  // Abonnement pris ou repris depuis l'appli par un responsable (creerPaiement, metadata.fid) : celui qui paie devient
  // le responsable principal, l'ancien reste simple responsable (Tanguy, 09/12 ; payeur.js). Une commande du site n'a
  // pas de metadata.fid : celui qui a payé est déjà le principal de sa famille préparée.
  if (meta.fid) {
    await require('./payeur').devenirPrincipal(db, meta.fid, email, { logger })
      .catch((e) => logger.error(`Famille ${meta.fid} : responsable principal non mis à jour après le paiement`, e.message));
  }
  if (fid && meta.dejaInstallee === '1') await relierTabletteInstallee(fid, session.subscription, { reprise: meta.reprise === '1' });
  await confirmerCommande(ref, email, code);
}

// Commande payée par prélèvement SEPA, la banque n'a pas encore répondu : un e-mail tout de suite, une seule fois (31/12).
// Avant, le client ne recevait rien pendant plusieurs jours. La confirmation (confirmerCommande) part à l'accord de la
// banque. Rien pour un abonnement pris dans l'appli, tablette déjà installée : rien n'est à envoyer.
async function direCommandeRecue(ref, email, code) {
  const c = await db.runTransaction(async (t) => {
    const x = (await t.get(ref)).data();
    if (x.mailRecue || x.mailConfirmation || x.expedition !== 'paiement-en-attente') return null;
    t.update(ref, { mailRecue: FieldValue.serverTimestamp() });
    return x;
  });
  if (!c || !email) return;
  await envoyerMail(email, mail.commandeRecue({ nom: c.nom, code, relais: c.livraison, formule: c.formule, codePromo: c.codePromo || null, payeAujourdhui: c.payeAujourdhui }))
    .catch((e) => logger.error(`E-mail « commande reçue » non envoyé (${ref.id})`, e.message));
}

// Code promo d'une page de paiement : la remise de la session (ancienne forme : coupon et promotion_code en
// identifiants, nouvelle : discount.source…). → { code, pourcent, montant, duree, mois, remise } ou null.
async function codePromoDe(session) {
  const remise = (session.total_details && session.total_details.amount_discount) || 0;
  const d = (session.discounts || [])[0];
  if (!d && !remise) return null;
  let promo = d && d.promotion_code;
  let coupon = d && (d.coupon || (d.source && d.source.coupon));
  if (!d) {
    const plein = await stripe().checkout.sessions.retrieve(session.id, { expand: ['discounts'] });
    const x = (plein.discounts || [])[0] || {};
    promo = x.promotion_code;
    coupon = x.coupon || (x.source && x.source.coupon);
  }
  if (typeof promo === 'string') promo = await stripe().promotionCodes.retrieve(promo);
  if (!coupon && promo) coupon = promo.coupon || (promo.promotion && promo.promotion.coupon);
  coupon = await couponLu(coupon);
  // Coupon limité à certains produits : vise-t-il aussi les mois, ou seulement la mise en service ?
  const limite = Boolean(coupon && coupon.applies_to);
  const resume = regles.codePromoResume(promo, coupon,
    limite ? produitAbonnement(await stripe().subscriptions.retrieve(session.subscription)) : null);
  return resume ? { ...resume, remise } : null;
}

// Coupon lu avec sa limite « s'applique à » (applies_to), que Stripe ne donne que si on la demande. Coupon effacé depuis
// dans Stripe : ce que la remise en dit encore.
async function couponLu(coupon) {
  if (!coupon) return null;
  const id = typeof coupon === 'string' ? coupon : coupon.id;
  if (!id) return coupon;
  try {
    return await stripe().coupons.retrieve(id, { expand: ['applies_to'] });
  } catch (e) {
    if (e.code === 'resource_missing' && typeof coupon === 'object') return coupon;
    throw e;
  }
}

// Produit Stripe du mois d'abonnement (identifiant), ou null.
function produitAbonnement(abo) {
  const item = ((abo.items && abo.items.data) || []).find((i) => i.price && i.price.recurring);
  const produit = item && item.price.product;
  return (produit && typeof produit === 'object' ? produit.id : produit) || null;
}

// Remises en cours d'un abonnement (codes promo), coupon lu. Aucune sur le message et pas de code noté sur la
// commande (`avecCode`) : rien n'est demandé à Stripe.
async function remisesDe(abo, avecCode = false) {
  if (!avecCode && !((abo.discounts && abo.discounts.length) || abo.discount)) return [];
  const plein = await stripe().subscriptions.retrieve(abo.id, { expand: ['discounts'] });
  const remises = (plein.discounts || []).filter((x) => x && typeof x === 'object');
  if (!remises.length && plein.discount) remises.push(plein.discount);
  for (const r of remises) {
    if (r.source && r.source.coupon) r.source.coupon = await couponLu(r.source.coupon);
    if (r.coupon) r.coupon = await couponLu(r.coupon);
  }
  return remises;
}

// Le prélèvement SEPA d'une commande annulée entre-temps (client ou admin) a fini par passer : l'argent
// est rendu tout de suite (rejouable sans double remboursement) et Papote est prévenu.
async function paiementApresAnnulation(ref, snap, avant = 0) {
  let detail;
  try {
    const rembourse = await rembourser(ref.id, casse.retenueTotale(snap.data()));
    await ref.update({ remboursement: { statut: 'fait', montant: rembourse, le: FieldValue.serverTimestamp() } });
    detail = `${mail.euros(rembourse - avant)} remboursés automatiquement`;
  } catch (e) {
    // Panne de Stripe, pas un refus : il renvoie son message plus tard, et le remboursement se refait tout seul.
    if (gestion.stripeSansReponse(e)) throw e;
    logger.error(`Commande ${ref.id} : remboursement après annulation refusé`, e.message);
    await ref.update({ 'remboursement.statut': 'echec', 'remboursement.erreur': e.message });
    detail = 'le remboursement automatique a échoué : à faire à la main dans Stripe';
  }
  await prevenirPapote(`Paiement reçu pour une commande annulée : ${snap.get('nom') || snap.get('email') || ref.id}`, snap,
    ['Aucune tablette à envoyer.', `La banque a confirmé le prélèvement SEPA d'une commande déjà annulée : ${detail}.`]);
}

// Client qui recommande : même IBAN ou même carte (empreinte Stripe), e-mail, téléphone ou adresse qu'une autre commande.
// commandes/{id}.alerteDoublon = { commandes: [{ id, code, nom }], mauvaisPayeur, raisons } ; l'admin le montre
// avant l'envoi (Tanguy, 2026-10-22), et un mauvais payeur déclenche aussi un e-mail à Papote. Rien n'est bloqué.
const normaliser = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
async function verifierDoublon(ref, session, email) {
  if ((await ref.get()).get('alerteDoublon')) return;
  const details = session.customer_details || {};
  const abo = await stripe().subscriptions.retrieve(session.subscription, { expand: ['default_payment_method'] });
  const pm = abo.default_payment_method && typeof abo.default_payment_method === 'object' ? abo.default_payment_method : null;
  const a = details.address || {};
  const empreinte = {
    iban: (pm && pm.sepa_debit && pm.sepa_debit.fingerprint) || null,
    ibanFin: (pm && pm.sepa_debit && pm.sepa_debit.last4) || null,
    // Même carte bancaire qu'une autre commande (empreinte Stripe, pas le numéro).
    carte: (pm && pm.card && pm.card.fingerprint) || null,
    carteFin: (pm && pm.card && pm.card.last4) || null,
    // Nom du titulaire du compte, affiché dans l'admin à côté de celui qui commande (souvent un proche).
    titulaire: (pm && pm.billing_details && pm.billing_details.name) || null,
    telephone: details.phone ? normaliser(details.phone).slice(-9) : null,
    adresse: a.line1 && a.postal_code ? `${normaliser(a.line1)}|${normaliser(a.postal_code)}` : null,
  };
  await ref.update({ empreinte });
  const requetes = [
    empreinte.iban && db.collection('commandes').where('empreinte.iban', '==', empreinte.iban).get(),
    empreinte.carte && db.collection('commandes').where('empreinte.carte', '==', empreinte.carte).get(),
    email && db.collection('commandes').where('email', '==', email).get(),
    empreinte.telephone && db.collection('commandes').where('empreinte.telephone', '==', empreinte.telephone).get(),
    empreinte.adresse && db.collection('commandes').where('empreinte.adresse', '==', empreinte.adresse).get(),
  ].filter(Boolean);
  const autres = new Map();
  for (const r of await Promise.all(requetes)) {
    for (const d of r.docs) {
      const c = d.data();
      // Une commande annulée avant l'envoi ne compte pas.
      if (d.id !== ref.id && !(c.expedition === 'annulee' && !c.envoyeeLe) && !c.offerte) autres.set(d.id, c);
    }
  }
  if (!autres.size) return;
  const raisons = new Set();
  for (const c of autres.values()) {
    const fam = c.fid ? await db.doc(`families/${c.fid}`).get() : null;
    regles.raisonsMauvaisPayeur(c, fam && fam.exists ? fam.get('abonnement.statut') : null).forEach((x) => raisons.add(x));
  }
  const alerte = {
    commandes: [...autres].map(([id, c]) => ({ id, code: c.code ? regles.afficherCode(c.code) : null, nom: c.nom || c.email || null })),
    mauvaisPayeur: raisons.size > 0,
    raisons: [...raisons],
  };
  await ref.update({ alerteDoublon: alerte });
  if (alerte.mauvaisPayeur) {
    const snap = await ref.get();
    await prevenirPapote(`Ne pas envoyer : ${snap.get('nom') || email || 'un client'} a déjà été mauvais payeur`, snap,
      ['Vérifiez avant d\'envoyer la tablette.', `Nouvelle commande d'un client déjà connu (${alerte.raisons.join(', ')}).`]);
  }
}

// Paiement réussi mais douteux (fausses-commandes.js) : noté sur la commande et Papote prévenu, avant l'envoi. Rien n'est
// refusé tout seul. Rien à regarder pour une reprise ou un code promo à 100 % (aucun paiement).
async function verifierRisque(ref, session) {
  const id = typeof session.invoice === 'string' ? session.invoice : (session.invoice || {}).id;
  if (!id) return;
  const facture = await stripe().invoices.retrieve(id, { expand: ['payment_intent.latest_charge'] });
  const pi = facture.payment_intent;
  await signalerDoute(ref, faussesCommandes.raisonsDuDoute(pi && typeof pi === 'object' ? pi.latest_charge : null));
}
const PAS_PARTIE = ['a-preparer', 'paiement-en-attente'];
async function signalerDoute(ref, raisons) {
  const snap = await faussesCommandes.signaler(db, ref, raisons);
  if (!snap) return;
  if (snap.get('expedition') === 'annulee') return; // rien n'est parti ni ne partira : noté sur la commande, sans alarme
  const qui = snap.get('nom') || snap.get('email') || ref.id;
  const partie = !PAS_PARTIE.includes(snap.get('expedition'));
  await prevenirPapote(partie ? `Paiement douteux, tablette déjà partie : ${qui}` : `Vérifier avant d'envoyer : ${qui}`, snap, [
    partie ? 'Appelez le client au numéro de sa commande.' : 'Appelez le client avant d\'envoyer la tablette.',
    `Ce qui a été vu : ${raisons.join(', ')}. C'est peut-être un vrai client.`,
    ...(partie ? [] : ['S\'il répond et que tout est normal, touchez « C\'est vérifié » sur la commande. Sinon, annulez-la : il est remboursé.']),
  ]);
}

// Beaucoup de prélèvements commandés le même jour et pas encore confirmés : chacun garde une tablette quelques jours.
async function prevenirPrelevementsEnAttente() {
  const n = await faussesCommandes.prelevementsEnAttente(db);
  if (n < faussesCommandes.PRELEVEMENTS_JOUR || !await faussesCommandes.uneFoisPar(db, 'prelevementsEnAttente', 24 * 3600e3)) return;
  await prevenirPapote(`${n} commandes par prélèvement en un jour, pas encore confirmées`, null, [
    'Regardez si les noms et les adresses ont l\'air vrais.',
    'Chacune garde une tablette jusqu\'à la réponse de la banque, quelques jours. Si une commande est fausse, annulez-la dans l\'admin : sa tablette revient en vente tout de suite.',
  ]);
}

// Paiements refusés en rafale sur la page de commande : quelqu'un essaie peut-être des cartes volées.
async function refusSurLaPage(paiement) {
  const n = await faussesCommandes.noterRefus(db, paiement);
  if (n < faussesCommandes.REFUS_HEURE || !await faussesCommandes.uneFoisPar(db, 'refusEnRafale', 6 * 3600e3)) return;
  await prevenirPapote(`${n} paiements refusés en une heure sur le site`, null, [
    'Quelqu\'un essaie peut-être des cartes volées. Rien n\'a été encaissé sur ces essais.',
    'Regardez les nouvelles commandes avant d\'envoyer une tablette. Si cet e-mail revient, dites-le à Claude : les commandes peuvent être fermées un moment.',
  ]);
}

// Prélèvement SEPA refusé par la banque : commande annulée, abonnement arrêté, Papote prévenu.
async function paiementSepaRefuse(session) {
  if (!session.subscription) return;
  const ref = db.doc(`commandes/${session.subscription}`);
  const meta = session.metadata || {};
  // Abonnement pris dans l'appli, tablette déjà chez le proche : la commande est notée « envoyée » dès la page de paiement.
  const estInstallee = (c) => meta.dejaInstallee === '1' && c.get('expedition') === 'envoyee' && !c.get('retractation');
  // sepaRefusEnCours : reste tant que l'abonnement n'est pas arrêté chez Stripe. Avant (01/01), Stripe coupé à ce moment-là
  // laissait l'abonnement vivant derrière une commande annulée : les mois auraient été prélevés.
  const { snap, aFaire, installee } = await db.runTransaction(async (tx) => {
    const c = await tx.get(ref);
    // Refus reçu avant la commande (messages de Stripe en retard) : Stripe le renverra, la commande sera là.
    if (meta.formule && !c.get('expedition')) throw new Error('Refus reçu avant la commande : Stripe le renverra');
    if (c.get('sepaRefusEnCours')) return { snap: c, aFaire: true, installee: c.get('sepaRefusEnCours') === 'installee' };
    const deja = estInstallee(c);
    if (c.get('expedition') !== 'paiement-en-attente' && !deja) return { aFaire: false };
    tx.update(ref, { expedition: 'annulee', annulation: 'sepa-refuse', annuleeLe: FieldValue.serverTimestamp(), sepaRefusEnCours: deja ? 'installee' : 'oui' });
    return { snap: c, aFaire: true, installee: deja };
  });
  if (!aFaire) return;
  const abo = await stripe().subscriptions.retrieve(session.subscription);
  if (!['canceled', 'incomplete_expired'].includes(abo.status)) await stripe().subscriptions.cancel(session.subscription);
  await ref.update({ sepaRefusEnCours: FieldValue.delete() });
  // La facture refusée ne doit plus pouvoir être payée (abonnement arrêté), ni compter comme une dette si le client revient.
  try {
    const { data } = await stripe().invoices.list({ subscription: session.subscription, status: 'open', limit: 10 });
    for (const f of data) await stripe().invoices.voidInvoice(f.id);
  } catch (e) {
    logger.warn(`Commande ${ref.id} : facture refusée non annulée`, e.message);
  }
  const envois = [envoyerMail(EMAIL_PAPOTE, mail.sepaRefuse({ nom: snap.get('nom'), email: snap.get('email'), papote: true, commande: ref.id, installee }))];
  if (snap.get('email')) envois.push(envoyerMail(snap.get('email'), mail.sepaRefuse({ nom: snap.get('nom'), installee })));
  (await Promise.allSettled(envois)).filter((r) => r.status === 'rejected')
    .forEach((r) => logger.error(`E-mail SEPA refusé non envoyé (${ref.id})`, r.reason));
}

// Moyen de paiement de la famille (families/{fid}.paiement, encart « Passer au prélèvement ») : noté à chaque
// prélèvement mensuel réussi (pas la mise en service payée à la commande), d'après le moyen que Stripe prélèvera
// le mois suivant (celui de l'abonnement, sinon celui du client). premierLe : le premier, jamais déplacé.
// → { moyen, expire } : 'carte', 'sepa'… et le mois de fin de la carte (« AAAA-MM »).
async function lireMoyen(abonnementId) {
  const abo = await stripe().subscriptions.retrieve(abonnementId, { expand: ['default_payment_method', 'customer.invoice_settings.default_payment_method'] });
  const pm = (abo.default_payment_method && typeof abo.default_payment_method === 'object' ? abo.default_payment_method : null)
    || (abo.customer && typeof abo.customer === 'object' && abo.customer.invoice_settings
      && typeof abo.customer.invoice_settings.default_payment_method === 'object' ? abo.customer.invoice_settings.default_payment_method : null);
  return { moyen: regles.moyenDe(pm && pm.type), expire: regles.expirationDe(pm) };
}
// Fin de carte : notée sur la commande ; sur la famille (l'appli prévient) seulement quand elle est proche.
async function noterFinDeCarte(fid, id, { moyen, expire }) {
  await db.doc(`commandes/${id}`).set({ carteExpire: expire }, { merge: true });
  const ref = db.doc(`families/${fid}`);
  const fam = await ref.get();
  if (!fam.exists || fam.get('abonnement.stripeSubscriptionId') !== id) return;
  const proche = moyen === 'carte' && regles.carteBientotFinie(expire, Date.now()) ? expire : null;
  const champs = {};
  if ((fam.get('paiement.carteExpire') || null) !== proche) champs['paiement.carteExpire'] = proche || FieldValue.delete();
  if (fam.get('paiement.moyen') && fam.get('paiement.moyen') !== moyen) champs['paiement.moyen'] = moyen;
  if (Object.keys(champs).length) await ref.update({ ...champs, 'paiement.majLe': FieldValue.serverTimestamp() });
}
// Chaque matin, les cartes qui finissent bientôt sont relues chez Stripe : la banque ou le client a pu la changer.
async function cartesQuiExpirent() {
  const maintenant = Date.now();
  const cmds = await db.collection('commandes').where('carteExpire', 'in', regles.moisAVerifier(maintenant)).get();
  for (const c of cmds.docs) {
    if (!c.get('fid') || !regles.carteBientotFinie(c.get('carteExpire'), maintenant)) continue;
    try {
      const fam = await db.doc(`families/${c.get('fid')}`).get();
      if (!fam.exists || fam.get('abonnement.stripeSubscriptionId') !== c.id || fam.get('abonnement.statut') !== 'actif') continue;
      await noterFinDeCarte(c.get('fid'), c.id, await lireMoyen(c.id));
    } catch (e) {
      logger.error(`Commande ${c.id} : fin de carte illisible`, e.message);
    }
  }
}
async function noterMoyenPaiement(facture) {
  // Version d'API récente : l'abonnement est sous parent.subscription_details.
  const abonnementId = facture.subscription
    || (facture.parent && facture.parent.subscription_details && facture.parent.subscription_details.subscription);
  const id = typeof abonnementId === 'object' && abonnementId ? abonnementId.id : abonnementId;
  if (!id || facture.billing_reason !== 'subscription_cycle' || !(facture.amount_paid > 0) || (facture.metadata || {}).dernierMois === '1') return;
  const commande = await db.doc(`commandes/${id}`).get();
  const fid = commande.exists && commande.get('fid');
  if (!fid) return;
  const lu = await lireMoyen(id);
  const { moyen } = lu;
  const ref = db.doc(`families/${fid}`);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.get('abonnement.stripeSubscriptionId') !== id) return;
    tx.update(ref, {
      'paiement.moyen': moyen,
      'paiement.premierLe': snap.get('paiement.premierLe') || Timestamp.fromMillis(Date.now()),
      'paiement.majLe': FieldValue.serverTimestamp(),
    });
  });
  await noterFinDeCarte(fid, id, lu);
}

// Dernière facture en retard payée : si l'arrêt automatique était prévu, l'abonnement continue. Quand il restait deux mois,
// Stripe ne dit rien d'autre au second paiement (l'abonnement est déjà « active »).
// Abonnement d'une facture reçue de Stripe : selon la version d'API du compte, il est sous parent.subscription_details.
function abonnementDe(facture) {
  const s = facture.subscription || (facture.parent && facture.parent.subscription_details && facture.parent.subscription_details.subscription);
  return (typeof s === 'object' && s ? s.id : s) || null;
}
async function retardRegle(facture) {
  const id = abonnementDe(facture);
  if (!id) return;
  const fid = (await db.doc(`commandes/${id}`).get()).get('fid');
  if (!fid) return;
  const fam = await db.doc(`families/${fid}`).get();
  if (fam.exists && fam.get('abonnement.resiliationLe') && fam.get('abonnement.arretPar') === 'papote') await appliquer(fid, id);
}

// Facture d'un mois, encore en brouillon : les jours de pause pour impayé n'y sont pas comptés (pause-impaye.js).
async function retirerJoursDePause(facture, id) {
  const ref = db.doc(`commandes/${id}`);
  const c = (await ref.get()).data();
  if (!c || !c.fid) return null;
  const abonnement = (await db.doc(`families/${c.fid}`).get()).get('abonnement') || null;
  const fait = await pauseImpaye.ajuster({ stripe: stripe(), facture, commande: id, c, abonnement: abonnement && abonnement.stripeSubscriptionId === id ? abonnement : null });
  if (fait) logger.info(`Commande ${id} : jours de pause retirés de la facture ${facture} (${fait}).`);
  return fait;
}

// Mois prélevé sans retirer les jours de pause : Papote est prévenu, avec la somme à rendre.
async function verifierJoursDePause(facture) {
  const id = abonnementDe(facture);
  if (!id || facture.billing_reason !== 'subscription_cycle') return;
  const snap = await db.doc(`commandes/${id}`).get();
  if (!snap.exists || !(snap.get('pausesImpaye') || []).length) return;
  const x = pauseImpaye.prelevesEnTrop(await stripe().invoices.retrieve(facture.id), snap.data());
  if (!x) return;
  logger.warn(`Commande ${id} : facture ${facture.id} prélevée sans retirer ${x.jours} jours de pause.`);
  await prevenirPapote(`Jours de pause prélevés en trop : ${snap.get('nom') || snap.get('email') || id} (${mail.euros(x.trop)} à rendre)`, snap, [
    `Papote a été en pause ${x.jours} jours sur ${x.sur} pendant ce mois, et le mois a été prélevé en entier.`,
    `Remboursez ${mail.euros(x.trop)} depuis Stripe, facture ${facture.number || facture.id}.`,
    'Si cela se répète, le message « invoice.created » manque dans le webhook de Stripe.',
  ]);
}

// Mois d'abonnement prélevé alors que la carte du nouveau payeur est attendue : c'est l'ancien qui a payé.
async function noterAncienneCarte(facture) {
  const meta = facture.metadata || {};
  const lien = (meta.dernierMois === '1' && meta.commande) || facture.subscription
    || (facture.parent && facture.parent.subscription_details && facture.parent.subscription_details.subscription);
  const id = typeof lien === 'object' && lien ? lien.id : lien;
  if (!id || !/^[A-Za-z0-9_]{5,80}$/.test(id)) return;
  await carteAttendue.preleve({ db, commandeId: id, montant: facture.amount_paid || 0, quoi: 'mois d\'abonnement', prevenirPapote, logger });
}

// Moyen de paiement enregistré par « Payer à la place de… » (payerALaPlace). Dans l'ordre : ce responsable devient le
// payeur (famille, commande, fiche du client chez Stripe : payeur.changer), son moyen de paiement devient celui de
// l'abonnement, ceux de l'ancien payeur sont retirés de la fiche, puis un e-mail part à chacun des deux.
// Rejoué par Stripe (même événement deux fois) : rien ne change la 2e fois, et les e-mails ne repartent pas.
async function payeurEnregistre(session) {
  const meta = session.metadata || {};
  if (!meta.abonnement || !meta.fid || !meta.uid || !session.setup_intent) return;
  const intention = await stripe().setupIntents.retrieve(typeof session.setup_intent === 'string' ? session.setup_intent : session.setup_intent.id);
  const pm = typeof intention.payment_method === 'string' ? intention.payment_method : intention.payment_method && intention.payment_method.id;
  if (intention.status !== 'succeeded' || !pm) {
    logger.warn(`Nouveau payeur, moyen de paiement ${intention.id} : ${intention.status}, rien changé.`);
    return;
  }
  const ref = db.doc(`families/${meta.fid}`);
  const fam = await ref.get();
  const abo = await stripe().subscriptions.retrieve(meta.abonnement);
  if (!fam.exists || abo.customer !== session.customer || fam.get('abonnement.stripeSubscriptionId') !== abo.id) {
    logger.error(`Nouveau payeur : l'abonnement ${meta.abonnement} n'est plus celui de la famille ${meta.fid}, rien changé.`);
    return;
  }
  // Entre la page Stripe et sa validation, il a pu perdre son rôle ou quitter la famille : rien ne change alors.
  if (fam.get('createdBy') !== meta.uid && !(fam.get('admins') || []).includes(meta.uid)) {
    logger.warn(`Nouveau payeur : ${meta.uid} n'est plus responsable de la famille ${meta.fid}, rien changé.`);
    return;
  }
  // Le nom des factures : celui donné avec le moyen de paiement, sinon le prénom de l'appli.
  const moyen = await stripe().paymentMethods.retrieve(pm).catch(() => null);
  const membre = await ref.collection('members').doc(meta.uid).get();
  const nom = String((moyen && moyen.billing_details && moyen.billing_details.name)
    || (session.customer_details && session.customer_details.name) || (membre.exists && membre.get('name')) || '').trim().slice(0, 80) || null;
  const deja = fam.get('createdBy') === meta.uid;
  // Payeur choisi avant dans l'admin : sa carte, ou celle d'un autre responsable, remplace enfin celle de l'ancien.
  const suivie = await db.doc(`commandes/${abo.id}`).get();
  const note = suivie.get('carteAttendue') || null;
  const r = deja ? { ancien: null } : await require('./payeur').changer({ db, stripe: stripe(), fid: meta.fid, uid: meta.uid, nom, qui: `appli:${meta.uid}`, logger });
  // L'adresse tapée avec sa carte devient celle du client (factures, attestation, lettre en cas d'impayé).
  const tapee = [moyen && moyen.billing_details && moyen.billing_details.address, session.customer_details && session.customer_details.address]
    .find((a) => a && a.line1 && a.postal_code && a.city);
  const adresse = tapee && { line1: tapee.line1, line2: tapee.line2 || '', postal_code: tapee.postal_code, city: tapee.city, state: tapee.state || '', country: tapee.country || 'FR' };
  await stripe().customers.update(session.customer, { invoice_settings: { default_payment_method: pm }, ...(adresse ? { address: adresse } : {}) });
  await stripe().subscriptions.update(abo.id, { default_payment_method: pm });
  // Les anciens moyens de paiement quittent la fiche : la carte de l'ancien payeur ne peut plus être prélevée, ni
  // choisie par le nouveau sur la page Stripe. Un échec ici ne défait rien (le sien est déjà celui de l'abonnement).
  try {
    for (const type of ['card', 'sepa_debit']) {
      const { data } = await stripe().paymentMethods.list({ customer: session.customer, type, limit: 20 });
      for (const ancien of data) if (ancien.id !== pm) await stripe().paymentMethods.detach(ancien.id);
    }
  } catch (e) {
    logger.error(`Famille ${meta.fid} : ancien moyen de paiement pas retiré du client ${session.customer}`, e && e.message);
  }
  // Le refus d'avant était celui de l'autre payeur.
  await ref.update({ 'paiement.moyen': regles.moyenDe(moyen && moyen.type), 'paiement.refusLe': FieldValue.delete(), 'paiement.majLe': FieldValue.serverTimestamp() });
  await noterFinDeCarte(meta.fid, abo.id, { moyen: regles.moyenDe(moyen && moyen.type), expire: regles.expirationDe(moyen) });
  if (note) await carteAttendue.effacer(db, abo.id, meta.fid);
  // La page annonçait le retard : réglé tout de suite, sinon la famille resterait en pause avec une bonne carte.
  if (meta.factures) await direReglement(abo.id, await require('./regler').payer({ stripe: stripe(), id: abo.id, pm, session, logger }));
  if (!r.ancien && !note) return; // déjà fait (événement rejoué) : pas de 2e e-mail
  const famille = require('./nom-famille').nomDonne(fam.data());
  const prenom = (membre.exists && membre.get('name')) || null;
  const code = r.code || (r.ancien ? null : suivie.get('code')) || null;
  const envois = [envoyerMail(r.email || note.email, mail.payeurConfirme({ nom: prenom, famille, code: code ? regles.afficherCode(code) : null }))];
  if (note) {
    // Celui qui était vraiment prélevé, s'il est encore dans la famille (jamais après un décès ou un départ).
    const lui = await ref.collection('members').doc(note.ancien.uid).get();
    if (note.ancien.uid !== meta.uid && note.ancien.email && lui.exists) {
      envois.push(envoyerMail(note.ancien.email, mail.payeurRemplace({ nom: note.ancien.nom, famille, par: prenom })));
    }
    // Un autre a mis sa carte avant celui à qui on la demandait : il n'a plus rien à ajouter.
    if (note.uid !== meta.uid && (await ref.collection('members').doc(note.uid).get()).exists) {
      envois.push(envoyerMail(note.email, mail.payeurRemplace({ nom: note.prenom || note.nom, famille, par: prenom, sansCarte: true })));
    }
  } else if (r.avant && r.avant.email && r.avant.email.toLowerCase() !== r.email) {
    envois.push(envoyerMail(r.avant.email, mail.payeurRemplace({ nom: r.avant.nom, famille, par: prenom })));
  }
  (await Promise.allSettled(envois)).filter((x) => x.status === 'rejected')
    .forEach((x) => logger.error(`Famille ${meta.fid} : e-mail « nouveau payeur » non parti`, x.reason && x.reason.message));
}

// Carte donnée sur la page « Régler » (regler.js) : chaque mois dû est réglé. Refusé par la banque : un e-mail le dit, avec
// la somme qui reste et le même bouton ; réglé, l'appli et la tablette reviennent toutes seules (abonnementModifie).
async function reglementEnregistre(session) {
  const id = (session.metadata || {}).abonnement;
  if (!id) return;
  const r = await require('./regler').encaisser({ stripe: stripe(), ref: db.doc(`commandes/${id}`), session, logger });
  if (r) await direReglement(id, r);
}
async function direReglement(id, r) {
  const ref = db.doc(`commandes/${id}`);
  const c = (await ref.get()).data() || {};
  logger.info(`Commande ${ref.id} : retard, ${r.paye} centimes réglés, reste ${r.reste}.`);
  if (!r.reste || !(r.refuse || r.paye) || !c.email) return;
  const fam = c.fid ? await db.doc(`families/${c.fid}`).get() : null;
  await envoyerMail(c.email, mail.reglementRefuse({
    nom: c.nom, famille: fam && fam.exists ? require('./nom-famille').nomDonne(fam) : null, ...r, lien: await require('./regler').lienPour(ref),
  }));
}

// Mandat SEPA signé depuis l'appli (passerAuSepa) : ce compte devient le moyen de paiement du client et de
// l'abonnement ; l'encart disparaît (paiement.moyen « sepa »). Vérifie que l'abonnement est bien celui du client.
async function sepaEnregistre(session) {
  const meta = session.metadata || {};
  if (meta.sepa !== '1' || !meta.abonnement || !meta.fid || !session.setup_intent) return;
  const intention = await stripe().setupIntents.retrieve(typeof session.setup_intent === 'string' ? session.setup_intent : session.setup_intent.id);
  const pm = typeof intention.payment_method === 'string' ? intention.payment_method : intention.payment_method && intention.payment_method.id;
  if (intention.status !== 'succeeded' || !pm) {
    logger.warn(`Mandat SEPA ${intention.id} : ${intention.status}, rien changé.`);
    return;
  }
  const abo = await stripe().subscriptions.retrieve(meta.abonnement);
  if (abo.customer !== session.customer) {
    logger.error(`Mandat SEPA : l'abonnement ${meta.abonnement} n'est pas au client ${session.customer}, rien changé.`);
    return;
  }
  // Payeur changé pendant que la page était ouverte (la commande a pris un nouveau numéro) : ce compte est celui de l'ancien.
  if (meta.code && meta.code !== (await db.doc(`commandes/${abo.id}`).get()).get('code')) {
    logger.warn(`Mandat SEPA : page d'avant le changement de payeur de la famille ${meta.fid}, rien changé.`);
    await stripe().paymentMethods.detach(pm).catch((e) => logger.warn(`Famille ${meta.fid} : compte de l'ancien payeur pas retiré`, e.message));
    return;
  }
  await stripe().customers.update(session.customer, { invoice_settings: { default_payment_method: pm } });
  await stripe().subscriptions.update(abo.id, { default_payment_method: pm });
  const ref = db.doc(`families/${meta.fid}`);
  const fam = await ref.get();
  if (fam.exists && fam.get('abonnement.stripeCustomerId') === session.customer) {
    await ref.update({ 'paiement.moyen': 'sepa', 'paiement.sepaLe': Timestamp.fromMillis(Date.now()), 'paiement.majLe': FieldValue.serverTimestamp() });
  }
  logger.info(`Famille ${meta.fid} : passée au prélèvement SEPA.`);
}

// Tablette jamais rendue, prélèvement SEPA refusé par la banque quelques jours après : mise en demeure au client et Papote
// prévenu, comme pour un refus immédiat (restitutions).
async function direNonRenduRefuse(snap, erreur) {
  const c = snap.data();
  const montant = regles.penaliteRestitution(c);
  if (c.email) {
    await envoyerMail(c.email, mail.miseEnDemeure({ nom: c.nom, montant, impaye: require('./dette').enCours(c) }))
      .catch((e) => logger.error(`Commande ${snap.id} : mise en demeure non partie`, e.message));
  }
  await prevenirPapote(`Tablette non rendue, prélèvement refusé : ${c.nom || c.email || snap.id}`, snap,
    ['Relancer le prélèvement depuis Stripe, ou voir avec le client.', `La tablette n'a pas été rendue avant le ${mail.dateEnClair(c.restitution.avant.toMillis())} et le prélèvement de ${mail.euros(montant)} a été refusé (${erreur}).`]);
}

// Prélèvements faits hors de l'abonnement : le dernier mois (facture « dernierMois ») et le matériel non
// rendu (paiement « non rendu »). En SEPA, la banque peut refuser quelques jours après : l'admin le voit
// dans « À faire » (dernierMois.statut ou restitution.statut « echec »).
async function paiementAPart(type, objet) {
  const meta = objet.metadata || {};
  if (type === 'payment_intent.payment_failed' && !meta.commande) await refusSurLaPage(objet).catch((e) => logger.warn('Refus non compté', e.message));
  if (!meta.commande || !/^[A-Za-z0-9_]{5,80}$/.test(meta.commande)) return;
  const ref = db.doc(`commandes/${meta.commande}`);
  const snap = await ref.get();
  if (!snap.exists) return;
  if (type.startsWith('invoice.') && meta.dernierMois === '1') {
    const echec = type === 'invoice.payment_failed';
    // Refus reçu en retard, après le paiement (message renvoyé par Stripe) : la facture dit la vérité.
    if (echec && (await stripe().invoices.retrieve(objet.id)).status === 'paid') return;
    await ref.update({
      'dernierMois.statut': echec ? 'echec' : 'fait',
      // Notée ici aussi : la réponse de Stripe a pu se perdre à l'arrêt, et une annulation doit retrouver ce mois pour le rendre.
      'dernierMois.facture': objet.id,
      'dernierMois.erreur': echec ? erreurPaiement(objet.last_finalization_error || null) || 'Prélèvement refusé par la banque' : FieldValue.delete(),
    });
    if (echec) {
      await noterDetteALaFin(ref);
      // Refus d'un nouvel essai (dette.js) : déjà dit, et il n'y a rien à faire.
      if (snap.get('dernierMois.statut') === 'echec') return;
      await prevenirPapote(`Dernier mois non prélevé : ${snap.get('nom') || snap.get('email') || snap.id}`, snap, snap.get('motif') === 'deces' ? undefined
        : ['Rien à faire pour l\'instant : la somme est réclamée toute seule.', 'Deux nouveaux essais et deux e-mails avec le lien pour régler, puis un message ici si rien n\'est payé 30 jours après.']);
    }
  } else if (type === 'payment_intent.payment_failed' && meta.remplacement) {
    // Remplacement payant (casse, perte ou vol) prélevé en SEPA : la banque refuse quelques jours après, la tablette
    // neuve est déjà partie (audit argent, 11/11, A3). Un refus immédiat (carte) est déjà noté « refuse » : rien ici.
    const r = snap.get('remplacement') || {};
    if (r.statut !== 'preleve' || r.paiement !== objet.id) return;
    await ref.update({
      'remplacement.statut': 'echec',
      'remplacement.erreur': erreurPaiement(objet.last_payment_error) || 'Prélèvement refusé par la banque',
      'remplacement.majLe': FieldValue.serverTimestamp(),
    });
    await prevenirPapote(`Remplacement payant refusé par la banque : ${snap.get('nom') || snap.get('email') || snap.id}`, snap,
      ['Relancer le prélèvement depuis Stripe, ou voir avec le client.', `La banque a refusé ${mail.euros(r.montant || objet.amount || 0)} (${regles.RAISONS_REMPLACEMENT[r.raison] || 'remplacement'}) après le départ de la tablette de remplacement.`]);
  } else if (type === 'payment_intent.payment_failed' && meta.casse) {
    // Matériel rendu cassé prélevé en SEPA (casse.js) : refus de la banque quelques jours après. Avant le test du
    // « non rendu » ci-dessous : la description de la casse le contient aussi (facture du matériel).
    await gestion.casses.refusTardif(meta.commande, objet.id, erreurPaiement(objet.last_payment_error));
  } else if (type === 'payment_intent.payment_failed' && /non rendu/.test(objet.description || '')) {
    const erreur = erreurPaiement(objet.last_payment_error) || 'Prélèvement refusé par la banque';
    const avant = await db.runTransaction(async (tx) => {
      const c = await tx.get(ref);
      const r = c.get('restitution');
      // Tablette revenue ou abonnement repris entre-temps : cette somme était à rendre, elle n'est plus due.
      if (r && r.rembourse && r.rembourse.paiement === objet.id) {
        if (r.rembourse.statut === 'a-faire') tx.update(ref, { 'restitution.rembourse': FieldValue.delete(), ...(r.paiement === objet.id ? { 'restitution.paiement': FieldValue.delete() } : {}) });
        return null;
      }
      // Encore « attendue » : refus immédiat, noté et annoncé par celui qui vient de prélever (restitutions, tabletteRendue).
      if (!r || !['facturee', 'rendue'].includes(r.statut)) return null;
      // Refus d'un ancien essai arrivé en retard : le retour est réglé, ou par un autre paiement.
      if (r.paiement !== objet.id) return null;
      tx.update(ref, { 'restitution.statut': 'echec', 'restitution.erreur': erreur, 'restitution.majLe': FieldValue.serverTimestamp() });
      return r.statut;
    });
    if (!avant) return;
    // Matériel jamais rendu, prélevé en SEPA puis refusé quelques jours après : même suite qu'un refus immédiat.
    if (avant === 'facturee') await direNonRenduRefuse(snap, erreur);
    else await prevenirPapote(`Prélèvement du matériel refusé : ${snap.get('nom') || snap.get('email') || snap.id}`, snap);
  }
}

// Prélèvement SEPA d'un mois, refusé par la banque après la fin de l'abonnement : Stripe n'en dit rien d'autre. Réclamé (dette.js).
async function moisRefuseApresLaFin(facture) {
  const id = abonnementDe(facture);
  if (!id || !(await db.doc(`commandes/${id}`).get()).exists) return;
  const c = (await db.doc(`commandes/${id}`).get()).data();
  // Commande annulée (ou service offert) pendant que ce mois était à la banque : il n'est plus dû, sa facture ne reste pas à payer.
  if ((c.retractation || c.expedition === 'annulee' || c.offerte) && facture.billing_reason === 'subscription_cycle') {
    if ((await stripe().invoices.retrieve(facture.id)).status === 'open') await stripe().invoices.voidInvoice(facture.id);
    return;
  }
  const abo = await stripe().subscriptions.retrieve(id);
  if (abo.status === 'canceled' && !(abo.metadata && abo.metadata.annulation)) await noterDetteALaFin(db.doc(`commandes/${id}`));
}

// Commande annulée et remboursée pendant qu'un mois était encore à la banque (SEPA) : il vient d'arriver, il est rendu aussi.
// Remboursement qui attend le retour de la tablette (« au-retour ») : ce mois en fera partie.
async function moisPayeApresAnnulation(facture) {
  const meta = facture.metadata || {};
  const dernierMois = meta.dernierMois === '1' && /^sub_[A-Za-z0-9_]{1,80}$/.test(meta.commande || '');
  const id = dernierMois ? meta.commande : abonnementDe(facture);
  if (!id || !(dernierMois || facture.billing_reason === 'subscription_cycle')) return;
  const ref = db.doc(`commandes/${id}`);
  const c = (await ref.get()).data();
  if (!c || !(c.retractation || c.expedition === 'annulee')) return;
  const r = c.remboursement || {};
  if (['au-retour', 'en-cours'].includes(r.statut)) return;
  const abo = await stripe().subscriptions.retrieve(id);
  if (abo.status !== 'canceled') return; // l'annulation est en train de tout rendre
  // Mois payé avant l'annulation, message en retard : déjà rendu avec le reste.
  const lue = await stripe().invoices.retrieve(facture.id);
  const pi = lue.payment_intent && await stripe().paymentIntents.retrieve(typeof lue.payment_intent === 'string' ? lue.payment_intent : lue.payment_intent.id, { expand: ['latest_charge'] });
  const charge = pi && pi.latest_charge;
  if (!charge || charge.amount_refunded >= charge.amount) return;
  await paiementApresAnnulation(ref, await ref.get(), r.statut === 'fait' ? r.montant || 0 : 0);
}

async function commandeDuPaiement(paiement) {
  let commande = null;
  try {
    const pi = paiement && await stripe().paymentIntents.retrieve(
      typeof paiement === 'string' ? paiement : paiement.id, { expand: ['invoice'] });
    commande = (pi && pi.metadata && pi.metadata.commande)
      || (pi && pi.invoice && typeof pi.invoice === 'object' && (pi.invoice.subscription || (pi.invoice.metadata || {}).commande)) || null;
  } catch (e) {
    logger.warn('Contestation : paiement illisible', e.message);
  }
  return typeof commande === 'object' && commande ? commande.id : commande;
}

// La banque du porteur annonce une carte volée, souvent des jours avant la contestation (« early fraud warning »).
async function fraudeSignalee(avis) {
  const commande = await commandeDuPaiement(avis.payment_intent);
  const ref = commande ? db.doc(`commandes/${commande}`) : null;
  if (ref && (await ref.get()).exists) await signalerDoute(ref, ['la banque annonce une carte volée ou utilisée sans accord']);
  else await prevenirPapote('Une banque annonce une carte volée : commande inconnue', null, ['Regardez ce paiement dans Stripe.']);
}

const erreurPaiement = (e) => (e && (e.message || e.code)) || null;

// Centimes déjà remboursés par Papote sur ce paiement (0 si Stripe ne répond pas).
async function dejaRembourse(paiement) {
  try {
    const pi = await stripe().paymentIntents.retrieve(typeof paiement === 'string' ? paiement : paiement.id, { expand: ['latest_charge'] });
    return (pi.latest_charge && pi.latest_charge.amount_refunded) || 0;
  } catch (e) {
    logger.warn('Contestation : remboursement déjà fait illisible', e.message);
    return 0;
  }
}

// Prélèvement contesté par le client auprès de sa banque (SEPA : 8 semaines sans motif, 13 mois sinon), puis l'issue du
// litige (contestations.js). En SEPA il n'y a pas de défense possible : le litige arrive déjà perdu.
async function contestation(litige) {
  const commande = await commandeDuPaiement(litige.payment_intent);
  // Déjà remboursé par Papote, puis repris par la banque : le client a l'argent deux fois.
  const rendu = await dejaRembourse(litige.payment_intent);
  const { snap, issue, change } = commande ? await contestations.noter(db, db.doc(`commandes/${commande}`), litige, { rendu }) : { snap: null, issue: null, change: true };
  if (!change) return;
  const qui = snap ? snap.get('nom') || snap.get('email') || snap.id : 'commande inconnue';
  const somme = mail.euros(litige.amount);
  const dejaDit = `Papote avait déjà remboursé ${mail.euros(rendu)} sur ce paiement.`;
  if (issue === 'gagnee') {
    const du = snap ? await rendreApresLitige(snap.ref, litige) : null;
    if (du) {
      await prevenirPapote(`Litige gagné, somme due au client (${mail.euros(du.montant)}) : ${qui}`, snap,
        [du.fait ? 'Rien à faire : Papote vient de la lui rendre.' : 'Rendre cette somme au client depuis Stripe, si vous ne l\'avez pas déjà fait autrement.',
          'La banque a rendu l\'argent à Papote, mais la commande était annulée, ou la tablette déjà rendue.']);
      return;
    }
    await prevenirPapote(`Litige gagné (${somme}) : ${qui}`, snap, ['Rien à faire : l\'argent reste chez Papote.', 'La banque a donné raison à Papote.']);
    return;
  }
  const annulee = snap && snap.get('expedition') === 'annulee' && !rendu;
  const aFaire = snap && PAS_PARTIE.includes(snap.get('expedition')) ? 'N\'envoyez pas la tablette. ' : '';
  await prevenirPapote(issue === 'perdue' ? `Paiement repris par la banque (${somme}) : ${qui}` : `Prélèvement contesté (${somme}) : ${qui}`, snap,
    issue === 'perdue'
      ? [`${aFaire}${annulee ? 'Rien à récupérer : la commande est annulée.' : 'Appelez le client : cette somme reste à payer. La ligne reste dans « À faire » jusqu\'à « C\'est réglé » sur sa commande.'}`,
        'Le client a contesté un prélèvement auprès de sa banque, qui a repris l\'argent pour de bon.', rendu && dejaDit]
      : [`${aFaire}Répondre au litige dans Stripe.`, 'Le client a contesté un prélèvement auprès de sa banque, qui reprend l\'argent.', rendu && dejaDit]);
}

// Litige gagné : l'argent revient chez Papote. S'il était dû au client (tablette rendue ou abonnement repris après le
// prélèvement des 200 €, commande annulée), le remboursement impossible pendant le litige reprend. → { montant, fait } ou null.
async function rendreApresLitige(ref, litige) {
  const paiement = typeof litige.payment_intent === 'string' ? litige.payment_intent : (litige.payment_intent || {}).id;
  const c = (await ref.get()).data() || {};
  const m = (c.restitution || {}).rembourse || {};
  if (paiement && m.paiement === paiement && m.conteste) {
    await ref.update({ 'restitution.rembourse': { statut: 'a-faire', paiement, motif: m.motif || 'rendue' } });
    const montant = await rembourserMaterielRepris(ref);
    return montant === 0 ? null : { montant: montant || litige.amount, fait: montant != null };
  }
  // Casse « remboursée » pendant le litige (casse.js) : la banque avait rendu la somme au client, elle vient de la reprendre.
  const cassee = c.casse || {};
  if (paiement && cassee.paiement === paiement) {
    if (cassee.statut !== 'remboursee' || !cassee.repriseParBanque) return null;
    let fait = true;
    try {
      await stripe().refunds.create({ payment_intent: paiement, reason: 'requested_by_customer', metadata: { commande: ref.id, casse: `casse-${ref.id}` } },
        { idempotencyKey: `casse-litige-${ref.id}-${paiement}` });
    } catch (e) {
      logger.error(`Commande ${ref.id} : litige gagné sur la casse, remboursement refusé`, e.message);
      fait = false;
    }
    await ref.update({ 'casse.repriseParBanque': FieldValue.delete() });
    return { montant: litige.amount, fait };
  }
  // Le reste d'une commande annulée se rend au retour de la tablette : rien ici tant qu'elle est attendue.
  if (!paiement || !(c.expedition === 'annulee' || (c.retractation && (c.restitution || {}).statut === 'rendue'))) return null;
  // Matériel revenu abîmé, casse pas encore annoncée : la somme à rendre attend, comme au retour (casse.js).
  if (casse.attendAnnonce(c)) return null;
  try {
    const avant = await dejaRembourse(paiement);
    const total = await rembourser(ref.id, casse.retenueTotale(c));
    const montant = await dejaRembourse(paiement) - avant;
    if (montant <= 0) return null;
    await ref.update({ remboursement: { statut: 'fait', montant: total, le: FieldValue.serverTimestamp() } });
    return { montant, fait: true };
  } catch (e) {
    logger.error(`Commande ${ref.id} : litige gagné, remboursement refusé`, e.message);
    await ref.update({ 'remboursement.statut': 'echec', 'remboursement.erreur': e.message, 'remboursement.montant': litige.amount });
    return { montant: litige.amount, fait: false };
  }
}

// Remboursement accepté par Stripe puis refusé plus tard par la banque du client (carte ou compte fermé) : Stripe garde
// l'argent, il faut le rendre autrement. Celui d'une annulation de commande repasse « à faire » (« À faire » de l'admin).
// Compte Stripe de Papote vide (virement de la semaine déjà parti) : Stripe abandonne aussi le remboursement.
async function remboursementRefuse(remb) {
  const vide = remb.failure_reason === 'insufficient_funds';
  const id = (remb.metadata || {}).commande;
  const snap = id && /^[A-Za-z0-9_]{5,80}$/.test(id) ? await db.doc(`commandes/${id}`).get() : null;
  const c = snap && snap.exists ? snap : null;
  if (c && remb.metadata.motif === 'annulation' && c.get('remboursement.statut') === 'fait') {
    await c.ref.update({ 'remboursement.statut': 'echec', 'remboursement.erreur': vide ? 'pas assez d\'argent sur le compte Stripe' : 'refusé par la banque du client' });
  }
  await prevenirPapote(`${vide ? 'Remboursement pas parti' : 'Remboursement refusé par la banque'} (${mail.euros(remb.amount)}) : ${c ? c.get('nom') || c.get('email') || c.id : 'commande inconnue'}`,
    c, vide ? ['Alimenter le compte Stripe (Soldes, « Ajouter des fonds »), puis refaire ce remboursement depuis Stripe.', 'Le compte Stripe de Papote n\'avait pas assez d\'argent disponible. La banque du client n\'y est pour rien.']
      : ['Demander un autre compte au client, puis lui rendre la somme par virement.', 'La banque du client n\'a pas accepté le remboursement : l\'argent est revenu chez Stripe.']);
}

async function prevenirPapote(titre, snap, detail) {
  try {
    await envoyerMail(EMAIL_PAPOTE, mail.alerteAdmin({
      titre, detail: detail || ['Voir la commande dans l\'admin (À faire).'], commande: snap ? snap.id : null,
    }));
  } catch (e) {
    logger.error(`Alerte non envoyée : ${titre}`, e.message);
  }
}

// Ce que dit l'e-mail « commande confirmée » (au paiement, ou renvoyé à l'adresse corrigée).
async function infosConfirmation(premier, code) {
  const infos = { nom: premier.nom, code, relais: premier.livraison, proche: premier.proche || null, formule: premier.formule, delai: premier.delai,
    dejaInstallee: !!(premier.preparation && premier.preparation.recuPar === 'déjà installée'), reprise: premier.reprise === true,
    codePromo: premier.codePromo || null, payeAujourdhui: premier.payeAujourdhui };
  // Famille préparée : le lien de l'e-mail ouvre l'appli avec le code famille (l'invitation à son e-mail suffit d'habitude).
  const lien = await lienDirectPayeur(premier);
  if (lien) infos.famille = lien;
  return infos;
}

// E-mails « commande confirmée » au client et « nouvelle commande » à Papote, une seule fois
// (Stripe peut renvoyer le même événement). Un échec d'envoi ne fait pas échouer le paiement.
const EMAIL_PAPOTE = 'contact@mapapote.fr';
async function confirmerCommande(ref, email, code) {
  const avant = (await ref.get()).data();
  if (avant.mailConfirmation) return;
  // Préparé AVANT de noter l'envoi : une lecture ratée ici laissait la commande « confirmée » sans aucun e-mail (01/01).
  const infos = await infosConfirmation(avant, code);
  const premier = await db.runTransaction(async (t) => {
    const snap = await t.get(ref);
    if (snap.get('mailConfirmation')) return null;
    t.update(ref, { mailConfirmation: FieldValue.serverTimestamp() });
    return snap.data();
  });
  if (!premier) return;
  await compterEtape('paye').catch((e) => logger.warn('Statistiques', e.message));
  const envois = [envoyerMail(EMAIL_PAPOTE, mail.nouvelleCommande({ ...infos, email, telephone: premier.telephone, commande: ref.id }))];
  if (email) envois.push(envoyerMail(email, mail.commandeConfirmee(infos)));
  const resultats = await Promise.allSettled(envois);
  resultats.filter((r) => r.status === 'rejected')
    .forEach((r) => logger.error(`E-mail de commande non envoyé (${ref.id})`, r.reason));
}

// ---------- Paniers abandonnés (functions/relances.js) ----------
const URL_COMMANDER = 'https://europe-west1-papote-famille.cloudfunctions.net/commander';
const emailValide = (e) => (typeof e === 'string' && e.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim())
  ? e.trim().toLowerCase() : null);
// Même clé que contacts/ dans gestion.js (onglet Clients, désinscription).
const cleContact = (email) => require('node:crypto').createHash('sha256').update(email).digest('hex').slice(0, 32);

// Ouverture du paiement depuis le site : panier noté dans paniers/{clé de l'e-mail}, un par personne
// (un nouvel essai repart de zéro), lu par l'onglet Clients.
// Avec l'accord, l'adresse rejoint contacts/ avec un jeton de désinscription.
async function noterPanier(sessionId, { email, accord, formule, relais, query }) {
  const requete = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (typeof v === 'string' && !['email', 'accord', 'relance'].includes(k)) requete.set(k, v);
  }
  await db.doc(`paniers/${cleContact(email)}`).set({
    session: sessionId, email, nom: relais.destinataire || null, telephone: null, formule,
    ...(accord ? { marketing: true } : {}),
    requete: requete.toString(), relances: 0,
    creeLe: FieldValue.serverTimestamp(),
  });
  if (!accord) return;
  const ref = db.doc(`contacts/${cleContact(email)}`);
  const snap = await ref.get();
  // Rien n'est payé ni prouvé à ce moment : quelqu'un qui s'est désinscrit le reste (listeAttente, plus bas).
  if (snap.exists && (snap.get('desinscritLe') || snap.get('desinscritAvant'))) return;
  await ref.set({
    email, consentement: true, source: 'commande', desinscritLe: FieldValue.delete(),
    ...(snap.exists && snap.get('jeton') ? {} : { jeton: require('node:crypto').randomBytes(16).toString('hex') }),
  }, { merge: true });
}

// Liste d'attente du lancement (site vitrine) : l'adresse rejoint contacts/ avec l'accord et un jeton de
// désinscription, source « liste-attente », pour l'e-mail d'ouverture des commandes (onglet Clients).
// Le site affiche « Être prévenu » à la place de « Commander » quand il n'y a plus de tablette.
// ?lat&lon : l'adresse exacte ; ?insee : une commune seule (part de sa surface bien couverte).
// Réveillée par garde-au-chaud.js : les cartes sont lues tout de suite, la première adresse n'attend pas (29/12).
if (process.env.K_SERVICE === 'couverture') setImmediate(() => { try { couverture.prechauffer(); } catch (e) { logger.warn('Cartes 4G', e.message); } });
// 512 Mo : avec les cartes Bouygues et Free, les 256 Mo d'origine débordaient et Google relançait la fonction (alerte du 01/01).
exports.couverture = onRequest({ cors: [/mapapote\.fr$/, /papote\.web\.app$/], maxInstances: 3, memory: '512MiB' }, async (req, res) => {
  if (req.query.insee) {
    const v = await couverture.verifierCommune(String(req.query.insee)).catch((e) => { logger.warn('Couverture', e.message); return undefined; });
    if (v === undefined) { res.status(503).json({ erreur: 'indisponible' }); return; }
    res.set('Cache-Control', 'public, max-age=86400');
    res.json(v || { part: 0, eligible: false });
    return;
  }
  res.set('Cache-Control', 'public, max-age=86400');
  res.json(couverture.verifier(req.query.lat, req.query.lon));
});

// { ouvert: false } tant que les commandes ne sont pas ouvertes : l'accueil et la page de commande proposent
// « Être prévenu » avec « Les commandes ouvrent très bientôt », au lieu de laisser remplir une commande refusée.
exports.stockDisponible = onRequest({ cors: [/mapapote\.fr$/, /papote\.web\.app$/], maxInstances: 2, secrets: [STRIPE_SECRET] },
  stock.routeDisponible(db, logger, { ouvert: commandePermise }));

// Garde-fous de la liste d'attente (audit sécurité 11/11, L1, A28) : sans compte, n'importe qui pouvait y inscrire des
// centaines d'adresses et vider le quota Brevo en une minute avec des « C'est noté ». Désormais :
//  - 5 demandes par heure et par adresse internet (comme commander, stock.js) : au-delà, 429 et rien n'est noté ;
//  - 50 « C'est noté » par jour pour tout le monde : au-delà, l'adresse est notée dans contacts/ mais sans e-mail
//    (elle recevra quand même l'e-mail d'ouverture des commandes) ;
//  - un champ piège (adresse2) rempli : réponse « réussi » sans rien noter ni envoyer (robots) ;
//  - et, comme tout e-mail de confort, rien ne part quand il reste moins de 100 envois Brevo dans la journée.
// L'adresse internet est gardée hachée (limites/attente-ip-…), avec les heures des demandes de la dernière heure.
const ATTENTE_HEURE_IP = 5;
const ATTENTE_MAILS_JOUR = 50;

async function attenteTropDeDemandes(ip) {
  const maintenant = Date.now();
  const cle = require('node:crypto').createHash('sha256').update(`attente:${ip || '?'}`).digest('hex').slice(0, 32);
  const ref = db.doc(`limites/attente-ip-${cle}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const recentes = ((snap.exists && snap.get('essais')) || []).filter((t) => typeof t === 'number' && t > maintenant - 3600e3);
    if (recentes.length >= ATTENTE_HEURE_IP) return true;
    tx.set(ref, { essais: [...recentes, maintenant], expireLe: Timestamp.fromMillis(maintenant + 3600e3) });
    return false;
  });
}

// Un « C'est noté » de plus aujourd'hui (jour de Paris) ? false au-delà de 50 : l'adresse est notée sans e-mail.
async function attenteMailPermis() {
  const ref = db.doc(`limites/attente-mails-${quotaCourriels.jourParis(Date.now())}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const n = (snap.exists && snap.get('n')) || 0;
    if (n >= ATTENTE_MAILS_JOUR) return false;
    tx.set(ref, { n: n + 1 }, { merge: true });
    return true;
  });
}

exports.listeAttente = onRequest({ cors: [/mapapote\.fr$/, /papote\.web\.app$/], maxInstances: 2, secrets: [MAIL_MOT_DE_PASSE] }, async (req, res) => {
  const d = req.method === 'POST' && req.body && typeof req.body === 'object' ? req.body : {};
  // Champ piège (adresse2, caché hors de l'écran sur le site, A28) : seul un robot le remplit. Il croit avoir réussi,
  // rien n'est noté ni envoyé.
  if (d.adresse2 != null && String(d.adresse2).trim() !== '') {
    logger.warn('Liste d\'attente : champ piège rempli, demande ignorée');
    res.status(204).end();
    return;
  }
  const email = emailValide(d.email);
  // Être prévenu du retour du stock ne demande plus d'accorder les nouvelles de Papote (Tanguy, 30/11, accord CNIL
  // libre) : « accord » ne dit plus que si la personne veut AUSSI les nouvelles (consentement des e-mails d'information).
  if (!email) {
    res.status(400).json({ erreur: 'E-mail manquant.' });
    return;
  }
  const prenom = typeof d.prenom === 'string' ? d.prenom.trim().slice(0, 60) : '';
  // Téléphone facultatif, pour que Tanguy rappelle dès qu'une tablette arrive (2026-10-30) : portable français seulement.
  const telephone = relances.portableFrancais(d.telephone);
  if (telephone === false) {
    res.status(400).json({ erreur: 'Numéro de portable français (06 ou 07) seulement.' });
    return;
  }
  if (await attenteTropDeDemandes(stock.adresseVisiteur(req))) {
    logger.warn(`Liste d'attente : plus de ${ATTENTE_HEURE_IP} demandes en une heure depuis la même adresse internet, refusée`);
    res.status(429).json({ erreur: 'Trop de demandes. Réessayez dans une heure.' });
    return;
  }
  const ref = db.doc(`contacts/${cleContact(email)}`);
  const snap = await ref.get();
  const jeton = (snap.exists && snap.get('jeton')) || require('node:crypto').randomBytes(16).toString('hex');
  const desinscrit = snap.exists && (!!snap.get('desinscritLe') || snap.get('desinscritAvant') === true);
  const garde = snap.exists && snap.get('listeAttente') === true && snap.get('listeAttenteLe') && !snap.get('lancementEnvoyeLe') && !snap.get('desinscritLe');
  await ref.set({
    email, desinscritLe: FieldValue.delete(), ...(desinscrit ? { desinscritAvant: true } : {}),
    // Nouvelles acceptées : oui si la case est cochée ; sinon on ne retire pas un accord déjà donné ailleurs.
    // Personne ne prouve son adresse ici : remplie par un autre, la page ne redonne pas l'accord de quelqu'un qui s'est
    // désinscrit, et ne remplace ni son prénom ni son numéro (passe sécurité 31/12).
    ...(d.accord === true && !desinscrit ? { consentement: true } : snap.exists ? {} : { consentement: false }),
    ...(prenom && !(snap.exists && snap.get('prenom')) ? { prenom } : {}),
    ...(telephone && !(snap.exists && snap.get('telephone')) ? { telephone } : {}),
    ...(snap.exists ? {} : { source: 'liste-attente', creeLe: FieldValue.serverTimestamp() }),
    // La place dans la file (liste-attente.js) : se réinscrire avant d'avoir été prévenu ne la fait pas perdre.
    listeAttente: true, ...(garde ? {} : { listeAttenteLe: FieldValue.serverTimestamp() }), lancementEchecs: FieldValue.delete(),
    // Déjà prévenu une fois, puis réinscrit à une rupture suivante : il sera prévenu de nouveau au prochain retour de stock.
    lancementEnvoyeLe: FieldValue.delete(),
    jeton,
  }, { merge: true });
  res.status(204).end();
  // « C'est noté » (2026-10-30) : une fois par inscription, après la réponse au site (un échec d'envoi ne la bloque pas).
  if (snap.exists && snap.get('listeAttente') === true && !snap.get('desinscritLe')) return;
  await compterEtape('prevenir').catch((e) => logger.warn('Statistiques', e.message));
  try {
    if (!(await attenteMailPermis())) {
      logger.warn(`Liste d'attente : plus de ${ATTENTE_MAILS_JOUR} « C'est noté » aujourd'hui, inscription notée sans e-mail`);
      return;
    }
    await envoyerMail(email, mail.listeAttenteConfirmee({ prenom, telephone, desinscription: mail.lienDesinscription(cleContact(email), jeton) }));
  } catch (e) {
    logger.error(`Liste d'attente : confirmation non envoyée`, e.message);
  }
});

// Tâches que Tanguy peut couper dans l'admin (interrupteurs.js). gestion/taches est lu avant chacune.
const interrupteurs = require('./interrupteurs');
const siAllumee = (id, fn) => interrupteurs.avec(db, id, fn, { logger });

// Toutes les heures : la relance due (une seule, le lendemain à 19 h ; Tanguy, 14/12),
// seulement avec l'accord, sans paiement depuis et sans désinscription.
async function relancesPaniers() {
  const maintenant = Date.now();
  // Envoi raté ou stock revenu dans la nuit : on attend 8 h, jamais d'e-mail de relance à 3 h du matin.
  if (!require('./heures').deJour(maintenant)) return { n: 0 };
  let n = 0;
  const depuis = new Date(maintenant - 9 * relances.JOUR);
  const paniers = await db.collection('paniers').where('creeLe', '>=', depuis).get();
  let enRupture;
  for (const p of paniers.docs) {
    const d = p.data();
    if (!d.marketing || d.payeLe || !d.email || !d.creeLe) continue;
    const etape = relances.relanceDue(d.creeLe.toMillis(), d.relances, maintenant);
    if (!etape) continue;
    // Plus de tablette (10/12) : pas de « Votre commande vous attend » qui mènerait à « Être prévenu ». La relance
    // attend le retour du stock (9 jours au plus après le panier).
    if (enRupture === undefined) {
      enRupture = await stock.lireEtCompter(db, (q) => q.get(), maintenant).then((n) => !stock.vendable(n)).catch(() => false);
    }
    if (enRupture) continue;
    try {
      const deja = await db.collection('commandes').where('email', '==', d.email).limit(1).get();
      const contact = await db.doc(`contacts/${cleContact(d.email)}`).get();
      if (!deja.empty || (contact.exists && (contact.get('desinscritLe') || contact.get('consentement') === false))) {
        await p.ref.update({ relances: relances.RELANCES_MAX, relanceArretee: true });
        continue;
      }
      // Pas de lien « Ne plus recevoir » possible (fiche effacée depuis) : pas de relance du tout.
      if (!contact.exists || !contact.get('jeton')) {
        await p.ref.update({ relances: relances.RELANCES_MAX, relanceArretee: true });
        continue;
      }
      const desinscription = mail.lienDesinscription(contact.id, contact.get('jeton'));
      const lien = `${URL_COMMANDER}?${d.requete}&email=${encodeURIComponent(d.email)}&relance=${p.id}`;
      // Le seul rappel garde le texte court de l'ancien rappel du lendemain (etape 2, « Une question avant de vous
      // décider ? ») : Tanguy, 14/12 : « l'email est beaucoup trop long, garde l'ancien ».
      await envoyerMail(d.email, mail.relancePanier({ etape: 2, nom: d.nom, formule: d.formule, lien, desinscription }));
      await p.ref.update({ relances: etape, [`relance${etape}Le`]: FieldValue.serverTimestamp() });
      n += 1;
    } catch (e) {
      logger.error(`Relance ${etape} du panier ${p.id} non envoyée`, e.message);
    }
  }
  return { n };
}

// Liste d'attente prévenue toute seule, par petits groupes (liste-attente.js, Tanguy 29/12).
const attente = require('./liste-attente').brancher({
  db, logger, ouvert: commandesOuvertes,
  libres: () => stock.lireEtCompter(db, (q) => q.get(), Date.now()),
  envoyer: (l, contact) => mail.envoyer({
    smtp: MAIL_SMTP.value(), expediteur: MAIL_EXPEDITEUR.value(), motDePasse: MAIL_MOT_DE_PASSE.value(), a: l.email, enNombre: true,
    contenu: mail.lancement({ prenom: l.prenom, desinscription: contact.jeton ? mail.lienDesinscription(l.id, contact.jeton) : null }),
  }),
  // Quota du jour ou du mois, quand l'envoyeur en a un : les autres partent au passage suivant.
  permis: async (n) => (await quotaCourriels.permisEnNombreMaintenant(db, n)).permis,
  compter: (n) => quotaCourriels.compter(db, n, logger),
});

// Admin, page « Liste d'attente » : { action: 'lire' | 'arreter' | 'reprendre' } → la liste et où ça en est.
// Un nom à part, jamais une option de lancementListeAttente : une page plus récente que le serveur enverrait tout.
exports.gestionListeAttente = onCall(async (request) => {
  verifierAdmin(request, 'gestionListeAttente');
  await verifierFiche(request, 'gestionListeAttente');
  const { action = 'lire' } = request.data || {};
  if (!['lire', 'arreter', 'reprendre'].includes(action)) throw new HttpsError('invalid-argument', 'Action inconnue.');
  if (action !== 'lire') await attente.arreter(action === 'arreter', request.auth.token.email || request.auth.uid);
  return attente.etat();
});

// { test: true } : l'e-mail, seulement à l'admin qui appelle. Sans rien (bouton de l'ancienne page) : le groupe suivant
// tout de suite, avec les mêmes règles. Sans accord pour les nouvelles aussi : c'est le service demandé (30/11).
exports.lancementListeAttente = onCall({ secrets: [MAIL_MOT_DE_PASSE], timeoutSeconds: 540 }, async (request) => {
  verifierAdmin(request, 'lancementListeAttente');
  await verifierFiche(request, 'lancementListeAttente');
  if (request.data && request.data.test === true) {
    const email = request.auth.token.email;
    if (!email) throw new HttpsError('failed-precondition', 'Compte sans e-mail.');
    await envoyerMail(email, mail.lancement({ prenom: 'Tanguy', desinscription: `${mail.DESINSCRIPTION}?test=1` }));
    return { envoyes: 1, test: true };
  }
  // Commandes fermées : le bouton « Commander » de l'e-mail mènerait à « Être prévenu », et l'unique e-mail serait perdu.
  if (!commandesOuvertes()) {
    throw new HttpsError('failed-precondition', 'Les commandes ne sont pas encore ouvertes : la liste d\'attente sera prévenue à l\'ouverture. Rien n\'est parti.');
  }
  const e = await attente.lire();
  // « Une tablette est disponible » alors qu'aucune n'est en vente : la personne arriverait sur « Être prévenu » (10/12).
  if (!stock.vendable(e.libres)) {
    throw new HttpsError('failed-precondition', 'Aucune tablette n\'est en vente : mettez-en une « en vente » dans Stock avant de prévenir la liste d\'attente.');
  }
  const r = await attente.prevenir(require('./liste-attente').groupe(e.lignes, e.libres, Date.now()));
  return { ...r, restants: e.lignes.filter((l) => l.etat === 'attend').length - r.envoyes - r.erreurs };
});

// Prévenir toutes les familles d'un coup, par exemple en cas de panne (annonces.js, Tanguy 30/12).
const annonces = require('./annonces').brancher({
  db, logger,
  envoyer: (a, infos) => mail.envoyer({
    smtp: MAIL_SMTP.value(), expediteur: MAIL_EXPEDITEUR.value(), motDePasse: MAIL_MOT_DE_PASSE.value(), a, enNombre: true, contenu: mail.messageFamilles(infos),
  }),
  permis: async (n) => (await quotaCourriels.permisEnNombreMaintenant(db, n)).permis,
  compter: (n) => quotaCourriels.compter(db, n, logger),
  enPause: (maintenant) => require('./alertes').famillesEnPause(db, maintenant),
});

// Responsables de l'admin seulement. { action } :
//   lire                                   le message en cours, les derniers, combien de familles et de personnes
//   essai { titre, texte, sorte }          l'e-mail, seulement à celui qui appelle
//   envoyer { id, titre, texte, sorte, pour, panne, corrige, courriel }  le bandeau tout de suite ; pour : 'tous' ou
//     'responsables' ; panne : reste jusqu'à « réparé » ; corrige : l'identifiant du message dont on corrige le texte
//   courriels { id }                       puis ses e-mails (la page n'attend pas la réponse ; le reste part dans l'heure)
//   retirer { id }                         plus de bandeau, et les e-mails pas partis ne partent plus
exports.gestionAnnonce = onCall({ secrets: [MAIL_MOT_DE_PASSE], timeoutSeconds: 540 }, async (request) => {
  verifierAdmin(request, 'gestionAnnonce');
  await verifierFiche(request, 'gestionAnnonce');
  const d = request.data || {};
  const { action = 'lire' } = d;
  if (!['lire', 'essai', 'envoyer', 'courriels', 'retirer'].includes(action)) throw new HttpsError('invalid-argument', 'Action inconnue.');
  if (['envoyer', 'courriels', 'retirer'].includes(action) && !(typeof d.id === 'string' && /^[a-z0-9][a-z0-9-]{7,39}$/.test(d.id))) {
    throw new HttpsError('invalid-argument', 'Message introuvable. Rechargez la page.');
  }
  let ecrit = null;
  if (action === 'essai' || action === 'envoyer') {
    try { ecrit = require('./annonces').lireMessage(d); } catch (e) { throw new HttpsError('invalid-argument', e.message); }
  }
  if (action === 'essai') {
    const email = request.auth.token.email;
    if (!email) throw new HttpsError('failed-precondition', 'Compte sans e-mail.');
    try {
      // Pas de nouvel essai tout seul plus tard : l'échec est montré, et l'essai se redemande d'un toucher.
      await mail.envoyer({ smtp: MAIL_SMTP.value(), expediteur: MAIL_EXPEDITEUR.value(), motDePasse: MAIL_MOT_DE_PASSE.value(), a: email, sansReprise: true,
        contenu: mail.messageFamilles({ titre: ecrit.titre, texte: [ecrit.texte, ...(ecrit.sorte ? [`Avec carte SIM : ${require('./annonces').ligneSecours(ecrit.sorte, false)}`, `Sur la box : ${require('./annonces').ligneSecours(ecrit.sorte, true)}`] : [])].join('\n\n'), prenom: String(request.auth.token.name || '').trim().split(/\s+/)[0] }) });
    } catch (e) {
      logger.warn('Message aux familles : essai pas parti', e.message);
      throw new HttpsError('failed-precondition', 'L\'essai n\'est pas parti : l\'envoi des e-mails ne marche pas en ce moment.');
    }
    return { a: email };
  }
  if (action === 'envoyer' && !(await annonces.publier(d.id, ecrit, { courriel: d.courriel === true, corrige: typeof d.corrige === 'string' ? d.corrige : null, par: request.auth.token.email || request.auth.uid }))) {
    throw new HttpsError('failed-precondition', 'Ce message a déjà été envoyé, puis retiré. Rechargez la page pour l\'envoyer de nouveau.');
  }
  if (action === 'courriels') await annonces.courriels(d.id);
  if (action === 'retirer') await annonces.retirer(d.id);
  if (action === 'lire') return annonces.etat();
  // Fait : une relecture qui échoue ne doit pas le faire passer pour raté (la page relit seule).
  return annonces.etat().catch((e) => { logger.warn('Message aux familles : état illisible', e.message); return null; });
});

async function abonnementModifie(abo) {
  const commande = await db.doc(`commandes/${abo.id}`).get();
  // La famille notée sur la commande d'abord : le message peut être ancien (metadata.fid d'avant un changement de
  // famille, gestion.js delierAncienneFamille) ; metadata.fid seulement tant que la commande n'est pas reliée.
  const fid = (commande.exists && commande.get('fid')) || (abo.metadata && abo.metadata.fid);
  if (fid) await appliquer(fid, abo.id);
  else if (commande.exists) await commande.ref.update({ statutStripe: abo.status });
  // L'appli dit « Votre carte expire » : relue tout de suite, le client vient peut-être de la changer (page Stripe).
  if (fid && (await db.doc(`families/${fid}`).get()).get('paiement.carteExpire')) {
    await lireMoyen(abo.id).then((lu) => noterFinDeCarte(fid, abo.id, lu)).catch((e) => logger.warn(`Famille ${fid} : fin de carte illisible`, e.message));
  }
  await prelevementDernierMois(abo);
  if (abo.status === 'canceled' && commande.exists && !(abo.metadata && abo.metadata.annulation)) await noterDetteALaFin(commande.ref);
}
// Ne lève pas : le reste du message de Stripe est déjà traité.
const noterDetteALaFin = (ref) => require('./dette').noterALaFin({ stripe: stripe(), ref })
  .catch((e) => logger.error(`Commande ${ref.id} : mois impayés non notés à la fin de l'abonnement`, e.message));

// Paiement du mois écoulé : l'abonnement Stripe est prélevé d'avance après un premier mois sans
// prélèvement, donc le dernier mois utilisé (celui qui vient de finir) reste dû à l'arrêt.
// Seulement pour une résiliation (pas une commande annulée dans les 30 jours, ni un impayé).
// Une seule fois par commande (dernierMois noté dans commandes/{id}).
async function prelevementDernierMois(abo) {
  if (abo.status !== 'canceled') return;
  if (!(abo.cancellation_details && abo.cancellation_details.reason === 'cancellation_requested')) return;
  // Commande annulée par l'admin (gestionAnnulerCommande, colis revenu…) : la marque est posée chez Stripe AVANT
  // l'arrêt, donc le message « abonnement supprimé » la porte même s'il arrive avant l'écriture Firestore.
  if (abo.metadata && abo.metadata.annulation) return;
  const item = ((abo.items && abo.items.data) || []).find((i) => i.price && i.price.recurring);
  if (!item || !item.price.unit_amount) return;
  // Code promo de la commande (Tanguy, 23/12/2026) : Stripe ne l'applique pas à cette facture faite à part, il est
  // déduit ici. 100 % pour toujours : rien à prélever. Illisible : erreur, Stripe renvoie le message plus tard.
  const finMs = (abo.ended_at || abo.canceled_at || Math.floor(Date.now() / 1000)) * 1000;
  const plein = item.price.unit_amount * (item.quantity || 1);
  const ref = db.doc(`commandes/${abo.id}`);
  // Famille suspendue pour impayé dont Tanguy arrête l'abonnement (C2) : pas de dernier mois en plus de la dette.
  const commandeDoc = await ref.get();
  // Plus de commande (effacée par une remise à zéro, ou abonnement sans commande) : rien à prélever, et surtout ne pas
  // la recréer pour y noter le dernier mois.
  if (!commandeDoc.exists) return;
  const sansPause = regles.apresRemises(plein, await remisesDe(abo, Boolean(commandeDoc.get('codePromo'))), finMs, produitAbonnement(abo));
  const { montant, jours: joursPause } = pauseImpaye.auProrata(sansPause, finMs, pauseImpaye.joursEnPause(commandeDoc.data()),
    abo.current_period_start || item.current_period_start);
  const libelle = `Dernier mois d'abonnement Papote (mois écoulé${sansPause < plein ? ', code promo déduit' : ''}${joursPause ? `, sans les ${joursPause} jours de pause` : ''})`;
  const famille = commandeDoc.exists && commandeDoc.get('fid') ? await db.doc(`families/${commandeDoc.get('fid')}`).get() : null;
  if (famille && famille.exists && famille.get('abonnement.statut') === 'suspendu') {
    logger.info(`Commande ${abo.id} : famille suspendue, pas de dernier mois.`);
    return;
  }
  const aPrelever = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return false;
    const c = snap.data();
    if (c.dernierMois || c.retractation || c.offerte || ['a-preparer', 'paiement-en-attente', 'annulee'].includes(c.expedition)) return false;
    // Arrêt automatique pour impayé, retard réglé depuis (la famille n'est plus suspendue) : le client a lu « Aucun
    // nouveau mois ne sera prélevé », et la tablette était en pause une partie de ce mois.
    if (abo.metadata && abo.metadata.arretImpaye) {
      tx.set(ref, { dernierMois: { statut: 'aucun', montant: 0, motif: 'arrêt pour impayé', le: FieldValue.serverTimestamp() } }, { merge: true });
      return false;
    }
    // Hospitalisation de plus de 2 semaines pendant ce dernier mois (Tanguy, 12/11, A8) : il n'est pas prélevé.
    if (regles.moisOffertHospitalisation(c, finMs)) {
      tx.set(ref, { dernierMois: { statut: 'aucun', montant: 0, motif: 'hospitalisation de plus de 2 semaines dans le mois', le: FieldValue.serverTimestamp() } }, { merge: true });
      return false;
    }
    // Arrêté pendant que le colis roule, colis jamais retiré : la tablette n'a servi à personne.
    if (colisPasRetire(c) && regles.colisEncoreAttendu(c, Date.now())) {
      tx.set(ref, { dernierMois: { statut: 'aucun', montant: 0, motif: 'colis jamais retiré', le: FieldValue.serverTimestamp() } }, { merge: true });
      return false;
    }
    if (montant === 0) {
      tx.set(ref, { dernierMois: { statut: 'aucun', montant: 0, motif: sansPause ? 'en pause tout le mois' : 'code promo', le: FieldValue.serverTimestamp() } }, { merge: true });
      return false;
    }
    tx.set(ref, { dernierMois: { statut: 'en-cours', montant, libelle, le: FieldValue.serverTimestamp() } }, { merge: true });
    return true;
  });
  if (aPrelever) await facturerDernierMois(ref, abo, { montant, libelle });
}

// La facture du dernier mois, puis son prélèvement. essai > 0 : reprise du matin, ce que Stripe avait déjà fait est gardé.
async function facturerDernierMois(ref, abo, { montant, libelle, essai = 0 }) {
  const reprise = essai ? `-${essai}` : '';
  try {
    const client = typeof abo.customer === 'string' ? abo.customer : abo.customer.id;
    const moyen = abo.default_payment_method
      && (typeof abo.default_payment_method === 'string' ? abo.default_payment_method : abo.default_payment_method.id);
    let facture = essai ? (await stripe().invoices.list({ customer: client, limit: 50 })).data
      .find((f) => (f.metadata || {}).dernierMois === '1' && f.metadata.commande === abo.id) : null;
    if (facture && facture.status === 'void') {
      await ref.update({ 'dernierMois.statut': 'aucun', 'dernierMois.motif': 'facture annulée dans Stripe', 'dernierMois.facture': facture.id, 'dernierMois.erreur': FieldValue.delete() });
      return;
    }
    const ligneFaite = !facture && essai && (await stripe().invoiceItems.list({ customer: client, pending: true, limit: 50 })).data
      .some((l) => (l.metadata || {}).commande === abo.id);
    if (!facture && !ligneFaite) {
      await stripe().invoiceItems.create({
        customer: client, amount: montant, currency: 'eur', description: libelle, metadata: { commande: abo.id },
      }, { idempotencyKey: `dernier-mois-ligne-${abo.id}${reprise}` });
    }
    if (!facture) {
      facture = await stripe().invoices.create({
        customer: client, collection_method: 'charge_automatically', pending_invoice_items_behavior: 'include',
        ...(moyen ? { default_payment_method: moyen } : {}), metadata: { commande: abo.id, dernierMois: '1' },
      }, { idempotencyKey: `dernier-mois-facture-${abo.id}${reprise}` });
    }
    if (facture.status === 'draft') facture = await stripe().invoices.finalizeInvoice(facture.id);
    // Prélèvement SEPA : la banque confirme (ou refuse) quelques jours plus tard, voir paiementAPart.
    const payee = facture.status === 'paid' ? facture : await stripe().invoices.pay(facture.id)
      .catch((e) => { logger.warn(`Commande ${abo.id} : dernier mois en attente`, e.message); return null; });
    // Le message de Stripe (payé ou refusé, paiementAPart) a pu arriver avant : sa réponse compte.
    await db.runTransaction(async (tx) => {
      const vu = (await tx.get(ref)).get('dernierMois.statut');
      tx.update(ref, { 'dernierMois.facture': facture.id, ...(vu === 'en-cours' ? { 'dernierMois.statut': payee && payee.status === 'paid' ? 'fait' : 'en-attente' } : {}) });
    });
  } catch (e) {
    logger.error(`Commande ${abo.id} : dernier mois non prélevé`, e.message);
    // Commande effacée entre-temps : ne pas faire échouer tout le message (Stripe le renverrait pendant 3 jours).
    await ref.update({ 'dernierMois.statut': 'echec', 'dernierMois.erreur': e.message })
      .catch((err) => logger.warn(`Commande ${abo.id} : échec du dernier mois non noté`, err.message));
  }
}

// Chaque matin : un dernier mois sans facture (Stripe ne répondait pas, ou serveur coupé au milieu) est repris, trois matins de
// suite au plus ; ensuite « À faire » le dit (gestion.js). Un refus de la banque a sa facture : réclamé par dette.js.
async function derniersMoisARefaire(maintenant = Date.now()) {
  const rates = await db.collection('commandes').where('dernierMois.statut', 'in', ['echec', 'en-cours']).get();
  for (const snap of rates.docs) {
    try {
      const d = await db.runTransaction(async (tx) => {
        const c = (await tx.get(snap.ref)).data();
        if (!c || !regles.dernierMoisARefaire(c, maintenant)) return null;
        const essai = (c.dernierMois.essais || 0) + 1;
        tx.update(snap.ref, { 'dernierMois.statut': 'en-cours', 'dernierMois.essais': essai, 'dernierMois.essaiLe': maintenant, 'dernierMois.erreur': FieldValue.delete() });
        return { ...c.dernierMois, essai };
      });
      if (!d) continue;
      await facturerDernierMois(snap.ref, await stripe().subscriptions.retrieve(snap.id), { montant: d.montant, libelle: d.libelle || "Dernier mois d'abonnement Papote (mois écoulé)", essai: d.essai });
      // Refusé tout de suite, ou coupé pendant le prélèvement : réclamé comme les autres mois dus.
      await noterDetteALaFin(snap.ref);
    } catch (e) {
      logger.error(`Commande ${snap.id} : dernier mois non repris`, e.message);
    }
  }
}

// ---------- Page « Témoignages » du site vitrine (functions/avis.js, 21/12) ----------
// firebase.vitrine.json envoie « /temoignages » ici ; le gabarit vitrine/temoignages.html (non indexé) est relu toutes
// les 5 minutes. Seuls les avis visibles, datés et avec l'accord de la famille y paraissent ; sinon la page garde son
// message « Les premiers témoignages arrivent bientôt ». Gardée 10 minutes, comme l'accueil.
async function relireGabarit(g, fichier) {
  if (g.html && Date.now() - g.lu <= 300e3) return;
  const r = await fetch(`${SITE_VITRINE.value()}/${fichier}`);
  if (!r.ok) throw new Error(`${fichier} : ${r.status}`);
  g.html = await r.text();
  g.lu = Date.now();
}
const gabaritTemoignages = { html: '', lu: 0 };
exports.temoignages = onRequest({ maxInstances: 3, memory: '256MiB' }, async (req, res) => {
  if (req.method === 'OPTIONS') { res.status(204).end(); return; } // signe de garde-au-chaud.js : rien d'autre à faire
  try {
    // Gabarit et avis lus en même temps (27/12) : la page n'attend que le plus lent des deux.
    // Tous les avis (pas seulement les visibles) : la moyenne compte aussi les notes non publiées.
    const [, liste] = await Promise.all([
      relireGabarit(gabaritTemoignages, 'temoignages.html'),
      db.collection('avis').limit(1000).get().then((snap) => snap.docs.map((d) => d.data()))
        .catch((e) => { logger.warn('Témoignages illisibles', e.message); return []; }),
    ]);
    res.set('Cache-Control', 'public, max-age=600, s-maxage=600');
    res.type('html').send(avis.pageAvecTemoignages(gabaritTemoignages.html, liste));
  } catch (e) {
    logger.error('Page Témoignages', e);
    if (gabaritTemoignages.html) res.type('html').send(gabaritTemoignages.html);
    else res.redirect(302, '/temoignages.html');
  }
});

// ---------- Page d'accueil du site vitrine, avec les avis (functions/avis.js) ----------
// firebase.vitrine.json envoie « / » ici. Le gabarit vitrine/accueil.html est relu toutes les 5 minutes ;
// la page est gardée 10 minutes par le navigateur et le CDN (Tanguy, 20/11) : un avis modifié dans l'admin apparaît
// en 10 à 15 minutes, et le bouton « Commander » / « Être prévenu » peut avoir jusqu'à 10 minutes de retard.
const gabaritAccueil = { html: '', lu: 0 };
exports.accueil = onRequest({ maxInstances: 5, memory: '256MiB', secrets: [STRIPE_SECRET] }, async (req, res) => {
  if (req.method === 'OPTIONS') { res.status(204).end(); return; } // signe de garde-au-chaud.js : rien d'autre à faire
  try {
    // Gabarit, avis et stock lus en même temps (27/12) : avant, l'un après l'autre, le visiteur attendait la somme.
    // Stock écrit dans la page : « Commander » ou « Être prévenu » dès le premier dessin (Tanguy, 17/11). Gardée
    // 10 minutes (Tanguy, 20/11 ; /api/stock reste à 60 s) : la page de commande et le paiement revérifient le stock.
    const [, liste, etat] = await Promise.all([
      relireGabarit(gabaritAccueil, 'accueil.html'),
      db.collection('avis').where('visible', '==', true).limit(avis.MAX_AVIS * 2).get().then((snap) => snap.docs.map((d) => d.data()))
        .catch((e) => { logger.warn('Avis illisibles', e.message); return []; }),
      // Commandes pas encore ouvertes : « bientot » (Être prévenu, « Les commandes ouvrent très bientôt »).
      (async () => {
        if (!commandesOuvertes()) return 'bientot';
        if (stock.vendable(await stock.lireEtCompter(db, (q) => q.get(), Date.now()))) return true;
        return await stock.victimeDeSonSucces(db) ? 'succes' : false;
      })().catch((e) => { logger.warn('Accueil : stock illisible, la page le demandera', e.message); return null; }),
    ]);
    res.set('Cache-Control', 'public, max-age=600, s-maxage=600');
    res.type('html').send(stock.pageAvecStock(avis.pageAvecAvis(gabaritAccueil.html, liste), etat));
  } catch (e) {
    logger.error('Page d\'accueil', e);
    if (gabaritAccueil.html) res.type('html').send(avis.pageAvecAvis(gabaritAccueil.html, []));
    else res.redirect(302, '/accueil.html');
  }
});

// ---------- Statistiques de visite (sans cookie ni donnée personnelle) ----------
// Compteurs du jour dans statistiques/{AAAA-MM-JJ} : étapes du tunnel et provenance des visites (statistiques.js).
// Lecture : page « Statistiques » de l'admin (gestionStatistiques), ou outils/admin/statistiques.bat.
const statistiques = require('./statistiques');
function compterEtape(etape) {
  return db.doc(`statistiques/${statistiques.jourDeParis()}`).set({ [etape]: FieldValue.increment(1) }, { merge: true });
}

exports.compter = onRequest({ cors: true, maxInstances: 2 }, async (req, res) => {
  const plus = statistiques.increments({ ...req.query }, FieldValue);
  if (!plus) {
    res.status(400).end();
    return;
  }
  // Mode économie (economie.js, coupe-circuit des dépenses Google) : les visites ne sont plus comptées.
  if (await require('./economie').enEconomie()) {
    res.status(204).end();
    return;
  }
  await db.doc(`statistiques/${statistiques.jourDeParis()}`).set(plus, { merge: true });
  res.status(204).end();
});

// Page « Statistiques » de l'admin : les N derniers jours (7 à 365), avec le tunnel et la provenance.
exports.gestionStatistiques = onCall({ maxInstances: 2 }, async (request) => {
  droitsAdmin.exigerDroit(request, 'gestionStatistiques', HttpsError);
  await verifierFiche(request, 'gestionStatistiques');
  const jours = Math.min(365, Math.max(1, Math.round(Number((request.data || {}).jours) || 30)));
  const debut = statistiques.jourDeParis(Date.now() - (jours - 1) * 86400000);
  const snap = await db.collection('statistiques').where(FieldPath.documentId(), '>=', debut).get();
  const docs = snap.docs.map((d) => ({ id: d.id, data: d.data() })).sort((a, b) => a.id.localeCompare(b.id));
  return { periode: jours, debut, ...statistiques.resume(docs) };
});

// ---------- Tâches automatiques ----------
// Lancées par tachesHoraires (taches.js), chacune à son heure : voir taches.PLANNING.

// Avis de paiement retenus le soir ou la nuit (prevenirPaiement) : la notification part à partir de 8 h, seulement
// si la famille est toujours dans cet état (réglé entre-temps : rien ne part).
async function avisPaiementDuMatin() {
  if (!require('./heures').deJour()) return;
  const retenus = await db.collection('avisAuMatin').get();
  for (const d of retenus.docs) {
    try {
      await d.ref.delete();
      const fam = await db.doc(`families/${d.id}`).get();
      const { avis, graceJusqua } = d.data();
      if (!fam.exists || fam.get('abonnement.statut') !== (avis === 'impaye' ? 'impaye' : 'suspendu')) continue;
      // Comme prevenirPaiement : jamais le nom d'attente « Votre proche » tel quel, ni « Mamie » pour un Papi.
      const nom = require('./nom-famille').nomOuProche(fam);
      const responsables = await responsablesActifs(db, d.id, fam.data(), { logger });
      const notification = avis === 'impaye'
        ? { titre: 'Le paiement de Papote n\'a pas abouti', texte: `La tablette ${mail.deOuD(nom)}${nom} se mettra en pause le ${mail.dateEnClair(graceJusqua || Date.now() + regles.DELAI_GRACE_JOURS * 24 * 3600e3)}. Touchez pour régler.` }
        : { titre: 'Papote est en pause', texte: `L'abonnement ${mail.deOuD(nom)}${nom} n'a pas été réglé. Touchez pour régler : tout reviendra.` };
      await push.envoyer(db, d.id, responsables, { type: 'alerte', groupe: 'alerte-paiement', ...notification, fid: d.id, abonnement: '1' }, 24 * 3600);
    } catch (e) {
      logger.error(`Famille ${d.id} : avis de paiement du matin`, e.message);
    }
  }
}

async function finDeGrace() {
  const maintenant = Date.now();
  await avisPaiementDuMatin();
  await siAllumee('impayes', () => suspendreImpayes(maintenant));
  await finirTolerances(maintenant);
}

// Impayé depuis plus de 7 jours : la tablette se met en pause.
async function suspendreImpayes(maintenant) {
  let n = 0;
  // La mise en pause (et son e-mail) attend le jour, 8 h-20 h : jamais « Papote est en pause » à 3 h du matin.
  const impayes = require('./heures').deJour(maintenant)
    ? await db.collection('families').where('abonnement.statut', '==', 'impaye').get() : { docs: [] };
  for (const snap of impayes.docs) {
    if (regles.graceDepassee(snap.get('abonnement'), maintenant) && await retardEnRoute(snap.get('abonnement.stripeSubscriptionId'))) continue;
    // Relue dans une transaction : la tâche lancée deux fois au même instant (rare, chez Google) ne prévient qu'une fois,
    // et une famille qui vient de régler n'est pas mise en pause.
    const pause = await db.runTransaction(async (tx) => {
      const abonnement = (await tx.get(snap.ref)).get('abonnement') || {};
      if (abonnement.statut !== 'impaye' || !regles.graceDepassee(abonnement, maintenant)) return false;
      tx.update(snap.ref, {
        'abonnement.statut': 'suspendu',
        'abonnement.suspenduLe': Timestamp.fromMillis(maintenant),
        'abonnement.majLe': FieldValue.serverTimestamp(),
        rev: FieldValue.increment(1),
      });
      return true;
    });
    if (!pause) continue;
    logger.info(`Famille ${snap.id} suspendue : délai de grâce dépassé.`);
    // La famille est prévenue (C1) : la tablette affiche « la famille a été prévenue ».
    await prevenirPaiement(snap.id, snap.get('abonnement.stripeSubscriptionId'), 'suspendu', null);
    n += 1;
  }
  return { n };
}

async function finirTolerances(maintenant) {
  // Installation finie sans commande reliée (B3) : 48 h de tolérance, puis « aucun » (Papote en pause).
  // Installation jamais finie (F2) : 72 h après son début. pendantInstallation : « C'est parfait » redonne 48 h.
  const tolerees = await db.collection('families').where('abonnement.statut', '==', 'installation').get();
  for (const snap of tolerees.docs) {
    if (!regles.toleranceDepassee(snap.get('abonnement'), maintenant)) continue;
    const pendant = snap.get('installation.etape') !== 'fini';
    await snap.ref.update({
      abonnement: { statut: 'aucun', majLe: FieldValue.serverTimestamp(), ...(pendant ? { pendantInstallation: true } : {}) },
      rev: FieldValue.increment(1),
    });
    logger.warn(`Famille ${snap.id} : toujours aucune commande reliée ${pendant ? '72 h après le début de l\'installation' : '48 h après l\'installation'}, Papote en pause.`);
  }
}

// E-mail « Passer au prélèvement » (abonnement.mailSepaDu) : 15 jours après le premier prélèvement mensuel par carte,
// puis une seule relance 30 jours après. Le moyen est relu chez Stripe avant d'écrire (changé dans le portail ?).
// Sans attendre ces dates (Tanguy, 29/12) : carte qui expire bientôt, ou carte refusée puis retard réglé.
async function relancesSepa() {
  await cartesQuiExpirent();
  const maintenant = Date.now();
  let n = 0;
  const cartes = await db.collection('families').where('paiement.moyen', '==', 'carte').get();
  for (const snap of cartes.docs) {
    const quoi = regles.mailSepaDu(snap.data(), maintenant);
    if (!quoi) continue;
    const id = snap.get('abonnement.stripeSubscriptionId');
    // Carte d'un nouveau payeur attendue : on lui demande d'abord la sienne (carte-attendue.js).
    if (carteAttendue.deLaFamille(snap.data())) continue;
    try {
      const commande = await db.doc(`commandes/${id}`).get();
      // Prélèvements en pause (hospitalisation), ou pause finie depuis moins de 7 jours : pas de « Plus jamais de souci
      // de carte » à ce moment-là (3e passe « états de transition » et relectures des e-mails, 10/12). Rien n'est noté :
      // l'e-mail part plus tard.
      if (commande.exists && regles.sepaAttendPause(commande.data(), maintenant)) continue;
      const { moyen } = await lireMoyen(id);
      if (moyen !== 'carte') {
        await snap.ref.update({ 'paiement.moyen': moyen, 'paiement.majLe': FieldValue.serverTimestamp() });
        continue;
      }
      const email = commande.exists && commande.get('email');
      if (email) {
        await envoyerMail(email, mail.passerAuSepa({ nom: commande.get('nom'), famille: require('./nom-famille').nomDonne(snap), relance: quoi === 'relance', raison: quoi, expire: snap.get('paiement.carteExpire') || null, lien: APPLI_FAMILLE }));
        n += 1;
      }
      // Noté même sans adresse : l'encart de l'accueil reste là.
      const le = Timestamp.fromMillis(Date.now());
      await snap.ref.update({
        relance: { 'paiement.sepaRelanceLe': le },
        mail: { 'paiement.sepaMailLe': le },
        // Tient lieu de premier e-mail : la relance unique suit 30 jours après.
        refus: { 'paiement.sepaRefusMailLe': le, 'paiement.sepaMailLe': snap.get('paiement.sepaMailLe') || le },
        expire: { 'paiement.sepaExpireMail': snap.get('paiement.carteExpire') || null, 'paiement.sepaExpireMailLe': le, 'paiement.sepaMailLe': snap.get('paiement.sepaMailLe') || le },
      }[quoi]);
    } catch (e) {
      logger.error(`Famille ${snap.id} : e-mail « passer au prélèvement » non parti`, e.message);
    }
  }
  return { n };
}

// Tablette reçue depuis moins de 30 jours → date voulue du premier prélèvement (ms), sinon null.
function aRecaler(c, maintenant) {
  const recue = regles.receptionDe(c);
  if (c.expedition !== 'envoyee' || !c.envoyeeLe || recue == null || c.retractation) return null;
  const fin = regles.limiteRetractation(regles.enMillis(c.creeLe), regles.enMillis(c.envoyeeLe), recue);
  return fin > maintenant + 60 * 60 * 1000 ? fin : null;
}

// Commande payée, tablette pas encore partie ou colis pas encore retiré, premier prélèvement dans moins de 7 jours (A4) : repoussé, et Tanguy
// le voit dans « À faire » (premierRepousseLe). Lancée chaque matin avec restitutions.
async function premiersPrelevementsRepousses() {
  const maintenant = Date.now();
  const enAttente = await db.collection('commandes').where('expedition', 'in', ['a-preparer', 'paiement-en-attente', 'envoyee']).get();
  for (const snap of enAttente.docs) {
    if (!snap.id.startsWith('sub_') || snap.get('offerte')) continue;
    // Reçue, et Stripe coupé à ce moment-là (debutApresReception) : la date est restée celle estimée à l'envoi, trop tôt.
    const recue = aRecaler(snap.data(), maintenant);
    if (!recue && snap.get('expedition') === 'envoyee' && !(colisPasRetire(snap.data()) && regles.colisEncoreAttendu(snap.data(), maintenant))) continue;
    try {
      const abo = await stripe().subscriptions.retrieve(snap.id);
      if (abo.cancel_at) continue; // arrêt déjà demandé : sa date ne bouge pas
      const premier = regles.premierPrelevementDe(abo, maintenant);
      if (recue) {
        // Jamais avancée : une date plus lointaine a pu être choisie dans Stripe.
        if (!premier || recue - premier < 60 * 60 * 1000) continue;
        await stripe().subscriptions.update(snap.id, { trial_end: Math.ceil(recue / 1000), proration_behavior: 'none' });
        logger.warn(`Commande ${snap.id} : premier prélèvement recalé sur la réception, au ${new Date(recue).toISOString()}.`);
        continue;
      }
      const nouveau = regles.premierARepousser(snap.data(), premier, maintenant);
      if (!nouveau) continue;
      await stripe().subscriptions.update(snap.id, { trial_end: Math.ceil(nouveau / 1000), proration_behavior: 'none' });
      await snap.ref.update({ premierRepousseLe: maintenant, premierRepousseAu: Timestamp.fromMillis(nouveau) });
      logger.warn(`Commande ${snap.id} : pas encore reçue, premier prélèvement repoussé au ${new Date(nouveau).toISOString()}.`);
    } catch (e) {
      logger.error(`Commande ${snap.id} : premier prélèvement non repoussé`, e.message);
    }
  }
}

// Tablette incluse non rendue dans les 30 jours : le matériel prêté (abonnement.js, penaliteRestitution) prélevé sur le compte de l'abonnement.
async function restitutions() {
  // Lu d'abord : illisible, rien n'est prélevé et toute la tâche est refaite l'heure suivante.
  const prelevements = !(await interrupteurs.lire(db)).coupees.materiel;
  await siAllumee('impayes', async () => {
    const n = await arretsImpayes();
    await derniersMoisARefaire().catch((e) => logger.error('Derniers mois à reprendre : rien fait', e.message));
    // Mois impayés après l'arrêt : nouvel essai et rappel à J+7 et J+21, Papote prévenu à J+30 (dette.js, Tanguy 10/12).
    await require('./dette').reclamer({ db, stripe: stripe(), mail, envoyerMail, prevenirPapote, logger })
      .catch((e) => logger.error('Mois impayés : relances non faites', e.message));
    return { n };
  });
  // Payeur changé dans l'admin, sa carte pas encore ajoutée : rappels à J+3 et J+10.
  await carteAttendue.relancer({ db, mail, envoyerMail, logger }).catch((e) => logger.error('Cartes attendues : relances non faites', e.message));
  await premiersPrelevementsRepousses();
  await pausesHospitalisation();
  // Après les mois d'hospitalisation rendus : un jour n'est jamais remboursé deux fois.
  await require('./panne-prorata').suivre({ db, stripe: stripe(), logger }).catch((e) => logger.error('Jours de panne : rien calculé', e.message));
  await remboursementsMaterielAFaire();
  // Matériel rendu cassé, annoncé par e-mail avec photos il y a 14 jours et pas contesté : prélevé (casse.js).
  let preleves = 0;
  if (prelevements) {
    const casses = await gestion.casses.preleverDues().catch((e) => { logger.error('Casses à prélever : rien fait', e.message); return null; });
    preleves += (casses && casses.preleves) || 0;
  }
  await gestion.casses.rendreOubliees().catch((e) => logger.error('Casses jamais annoncées : rien rendu', e.message));
  const maintenant = Date.now();
  const attendues = await db.collection('commandes').where('restitution.statut', '==', 'attendue').get();
  for (const snap of attendues.docs) {
    const r = snap.get('restitution');
    // Annulée pendant que le colis roule, colis pas encore retiré : ni rappel ni prélèvement (Tanguy, 10/12). Retiré,
    // le mode d'emploi part et la date limite repart (suiviRetour) ; jamais retiré, il revient seul chez Papote.
    if (r.mailAuRetrait && !r.mailLe) continue;
    // Commande annulée, colis revenu chez Papote : plus rien à rendre.
    if (snap.get('expedition') === 'annulee') continue;
    // Noté avant l'envoi (tâche lancée deux fois au même instant : un seul e-mail) ; pas parti, la note est retirée.
    if (regles.rappelRestitutionDu(r, maintenant) && snap.get('email') && await db.runTransaction(async (tx) => {
      const actuelle = (await tx.get(snap.ref)).get('restitution');
      if (!actuelle || !regles.rappelRestitutionDu(actuelle, maintenant)) return false;
      tx.update(snap.ref, { 'restitution.rappelLe': FieldValue.serverTimestamp() });
      return true;
    })) {
      try {
        await envoyerMail(snap.get('email'), mail.rappelRestitution({
          compte: carteAttendue.compteDe(snap.data()),
          nom: snap.get('nom'), formule: snap.get('formule'), avant: r.avant.toMillis(), lien: r.qr || r.etiquette || null, qr: !!r.qr,
          montant: regles.penaliteRestitution(snap.data()), deces: snap.get('motif') === 'deces',
        }));
      } catch (e) {
        await snap.ref.update({ 'restitution.rappelLe': FieldValue.delete() }).catch(() => null);
        logger.error(`Commande ${snap.id} : rappel de retour non parti`, e.message);
      }
    }
    if (!regles.restitutionEchue(snap.get('restitution'), maintenant)) continue;
    // Jamais de prélèvement pour une tablette qui n'est pas partie (commande annulée avant l'envoi).
    if (!regles.materielParti(snap.data())) {
      logger.warn(`Commande ${snap.id} : retour attendu mais tablette jamais envoyée, rien prélevé.`);
      continue;
    }
    if (statuts.remplacanteJamaisPartie(snap.data())) {
      if (!r.sansFraisLe) {
        await snap.ref.update({ 'restitution.sansFraisLe': FieldValue.serverTimestamp() });
        await prevenirPapote(`Rien prélevé, la tablette de remplacement est chez vous : ${snap.get('nom') || snap.get('email') || snap.id}`, snap,
          ['Sur la commande, toucher « Matériel reçu », sans rien cocher : la tablette revient au stock.', 'L\'abonnement s\'est arrêté avant le départ de la tablette de remplacement. Le client n\'a rien à payer pour elle.'])
          .catch((e) => logger.warn(`Commande ${snap.id} : Papote non prévenu`, e.message));
      }
      continue;
    }
    // Tablette notée « Revenue » sur sa propre page (perdue puis retrouvée), « Matériel reçu » jamais touché : elle est chez
    // Papote, 200 € partaient quand même (5e semaine jouée, 01/01).
    const fiches = await db.collection('stock').where('commande', '==', snap.id).get();
    const ici = fiches.docs.find((t) => ['revenue', 'a-reparer'].includes(t.get('etat')));
    if (ici) {
      if (!r.sansFraisLe) {
        await snap.ref.update({ 'restitution.sansFraisLe': FieldValue.serverTimestamp() });
        await prevenirPapote(`Rien prélevé, la tablette est chez vous : ${snap.get('nom') || snap.get('email') || snap.id}`, snap,
          ['Sur la commande, toucher « Matériel reçu » et cocher ce qui est dans le colis.', `La tablette ${ici.get('ref') || ''} est notée revenue dans le stock, mais le retour n'est pas noté sur la commande.`.replace('  ', ' ')])
          .catch((e) => logger.warn(`Commande ${snap.id} : Papote non prévenu`, e.message));
      }
      continue;
    }
    // Colis de retour déjà déposé au point relais (QR scanné) : la tablette est en route, rien n'est prélevé ;
    // « Matériel reçu » clôt le retour à son arrivée. Suivi illisible : on réessaie la nuit suivante.
    const colis = colisDeRetour(snap.data());
    if (colis.length) {
      let suivis;
      try {
        suivis = await Promise.all(colis.map((x) => sendcloud.client(SENDCLOUD_API.value()).suivi(x)));
      } catch (e) {
        logger.warn(`Commande ${snap.id} : suivi du colis de retour illisible, prélèvement remis à demain`, e.message);
        continue;
      }
      if (!suivis.every((s) => sendcloud.nonDepose(s.statut))) {
        if (!r.enRouteLe) await snap.ref.update({ 'restitution.enRouteLe': FieldValue.serverTimestamp() });
        logger.info(`Commande ${snap.id} : délai dépassé mais colis de retour déposé, rien prélevé.`);
        continue;
      }
    }
    // Après un décès (Tanguy, 09/12 : « me prévenir d'abord », ligne « À faire » en rouge) : rien n'est prélevé tout
    // seul et aucune mise en demeure ne part. La commande est marquée (restitution.deuilAVoirLe) : l'admin dit
    // d'appeler la famille, Tanguy décide. Tablette rendue, abonnement repris : la marque part avec le retour.
    if (snap.get('motif') === 'deces') {
      if (!r.deuilAVoirLe) {
        await snap.ref.update({ 'restitution.deuilAVoirLe': FieldValue.serverTimestamp() });
        logger.warn(`Commande ${snap.id} : tablette pas rendue 60 jours après un décès, rien prélevé, Papote prévenu dans « À faire ».`);
      }
      continue;
    }
    // Code promo à 100 % pour toujours (Tanguy, 23/12/2026) : rien n'est prélevé ni réclamé. Papote est prévenu une
    // fois, la tablette reste à récupérer à la main.
    if (regles.materielOffert(snap.data())) {
      if (!r.sansFraisLe) {
        await snap.ref.update({ 'restitution.sansFraisLe': FieldValue.serverTimestamp() });
        await prevenirPapote(`Tablette non rendue, rien prélevé (code promo) : ${snap.get('nom') || snap.get('email') || snap.id}`, snap,
          ['Voir avec la famille pour récupérer la tablette.', `La tablette n'a pas été rendue avant le ${mail.dateEnClair(r.avant.toMillis())}. Le code promo ${(snap.get('codePromo') || {}).code || ''} couvre le matériel : rien n'est prélevé.`])
          .catch((e) => logger.warn(`Commande ${snap.id} : Papote non prévenu`, e.message));
      }
      continue;
    }
    // Prélèvements coupés par Tanguy : les rappels de retour partent, l'argent attend le rallumage.
    if (!prelevements) continue;
    // Une seule tentative de prélèvement par retour (Stripe oublie une clé d'idempotence au bout de 24 h) : la
    // tentative est notée avant l'appel. Tentative restée sans résultat (arrêt en plein milieu, réponse de Stripe
    // perdue ; audit du départ, 11/11) : reprise à partir d'une heure après, en regardant d'abord chez Stripe si le
    // prélèvement est passé (marque « restitution »), pour ne jamais prélever deux fois ni conclure à tort à un refus.
    const tentative = await db.runTransaction(async (tx) => {
      const c = (await tx.get(snap.ref)).get('restitution') || {};
      // Date relue : « Laisser plus de temps » a pu être touché depuis le début de la tâche.
      if (!regles.restitutionEchue(c, maintenant)) return null;
      if (c.prelevementTenteLe) {
        return c.prelevementTenteLe.toMillis && maintenant - c.prelevementTenteLe.toMillis() >= 60 * 60e3 ? 'reprise' : null;
      }
      tx.update(snap.ref, { 'restitution.prelevementTenteLe': FieldValue.serverTimestamp() });
      return 'premiere';
    });
    if (!tentative) continue;
    try {
      let paiement = null;
      if (tentative === 'reprise') {
        paiement = await gestion.paiementDejaPasse(snap.id, snap.id, 'restitution');
        if (paiement) logger.warn(`Commande ${snap.id} : prélèvement du matériel retrouvé chez Stripe (${paiement.id}), noté.`);
      }
      if (!paiement) {
        try {
          paiement = await preleverMateriel(snap.id, regles.penaliteRestitution(snap.data()), 'Papote : matériel non rendu',
            tentative === 'reprise' ? `restitution-${snap.id}-${new Date(maintenant).toISOString().slice(0, 10)}` : `restitution-${snap.id}`,
            { restitution: snap.id });
        } catch (e) {
          // Stripe a répondu non (4xx : carte refusée, moyen de paiement retiré…) : rien n'est parti.
          if (gestion.refusNet(e) || (e && e.statusCode >= 400 && e.statusCode < 500)) throw e;
          // Pas de réponse claire : le prélèvement est peut-être passé. On regarde ; sinon nouvel essai demain.
          paiement = await gestion.paiementDejaPasse(snap.id, snap.id, 'restitution').catch(() => null);
          if (!paiement) {
            logger.warn(`Commande ${snap.id} : pas de réponse claire de Stripe pour le matériel non rendu (${e.message}), nouvel essai demain.`);
            continue;
          }
        }
      }
      // Deux tâches en même temps : Stripe n'a prélevé qu'une fois (même clé), et seule la première note
      // « facturée » et prévient le client.
      const premiere = await db.runTransaction(async (tx) => {
        const vu = (await tx.get(snap.ref)).get('restitution') || {};
        // Tablette reçue, ou abonnement repris, pendant le prélèvement : rendu tout de suite.
        if (['rendue', 'annulee'].includes(vu.statut) && (vu.rembourse || {}).paiement !== paiement.id) {
          tx.update(snap.ref, { 'restitution.rembourse': { statut: 'a-faire', paiement: paiement.id, motif: vu.statut === 'rendue' ? 'rendue' : 'reprise' } });
          return 'a-rendre';
        }
        if (vu.statut !== 'attendue') return false;
        tx.update(snap.ref, {
          'restitution.statut': 'facturee',
          'restitution.paiement': paiement.id,
          'restitution.majLe': FieldValue.serverTimestamp(),
        });
        return true;
      });
      if (premiere === 'a-rendre') await rembourserMaterielRepris(snap.ref);
      if (premiere !== true) continue;
      preleves += 1;
      logger.info(`Commande ${snap.id} : tablette non rendue, ${mail.euros(regles.penaliteRestitution(snap.data()))} prélevés.`);
      // Le client sait ce qui a été prélevé et pourquoi (2026-10-30).
      if (snap.get('email')) {
        await envoyerMail(snap.get('email'), mail.materielNonRendu({ compte: carteAttendue.compteDe(snap.data()), nom: snap.get('nom'), montant: regles.penaliteRestitution(snap.data()), detail: regles.detailNonRendu(snap.data()), avant: r.avant.toMillis() }))
          .catch((e2) => logger.error(`Commande ${snap.id} : e-mail « matériel prélevé » non parti`, e2.message));
      }
    } catch (e) {
      // Carte expirée ou refusée : à relancer à la main, depuis le tableau de bord Stripe. Tanguy est prévenu (2026-10-30).
      // Tablette reçue ou abonnement repris pendant l'essai : plus rien à réclamer.
      const note = await db.runTransaction(async (tx) => {
        if ((await tx.get(snap.ref)).get('restitution.statut') !== 'attendue') return false;
        tx.update(snap.ref, { 'restitution.statut': 'echec', 'restitution.erreur': e.message, 'restitution.majLe': FieldValue.serverTimestamp() });
        return true;
      });
      if (!note) continue;
      logger.warn(`Commande ${snap.id} : prélèvement de la tablette non rendue refusé`, e.message);
      // Mise en demeure au client (Tanguy, 11/11) : rendre la tablette ou régler sous 8 jours.
      if (snap.get('email')) {
        await envoyerMail(snap.get('email'), mail.miseEnDemeure({
          nom: snap.get('nom'), montant: regles.penaliteRestitution(snap.data()),
          impaye: require('./dette').enCours(snap.data()),
        })).catch((e2) => logger.error(`Commande ${snap.id} : mise en demeure non partie`, e2.message));
      }
      await prevenirPapote(`Tablette non rendue, prélèvement refusé : ${snap.get('nom') || snap.get('email') || snap.id}`, snap,
        ['Relancer le prélèvement depuis Stripe, ou voir avec le client.', `La tablette n'a pas été rendue avant le ${mail.dateEnClair(r.avant.toMillis())} et le prélèvement de ${mail.euros(regles.penaliteRestitution(snap.data()))} a été refusé (${e.message}).`]);
    }
  }
  if (prelevements) await siAllumee('materiel', async () => ({ n: preleves }));
}

// Prélèvement du matériel sur le moyen de paiement de l'abonnement : gestion.js (aussi pour un remplacement payant).
const preleverMateriel = (...args) => gestion.preleverMateriel(...args);

// Le tableau de bord admin marque la tablette incluse comme revenue.
// Même règle que isAdmin() des règles Firestore et que gestion.js : le badge admin seulement.
// fonction : son nom dans droits-admin.js (une personne ajoutée n'entre que dans ses espaces, 21/12).
function verifierAdmin(request, fonction) {
  droitsAdmin.exigerDroit(request, fonction, HttpsError);
}
// Personne retirée de l'admin, badge encore valable une heure : sa fiche est relue (gestion.js, verifierFiche).
const verifierFiche = (request, fonction) => droitsAdmin.exigerFiche(request, fonction, db, HttpsError);

// Prélèvement des éléments manquants déjà passé chez Stripe pour cette commande, et pas remboursé (sinon null).
async function manquantsPreleves(id) {
  const p = await gestion.paiementDejaPasse(id, id, 'manquants');
  if (!p) return null;
  const pi = await stripe().paymentIntents.retrieve(p.id, { expand: ['latest_charge'] });
  return pi.latest_charge && pi.latest_charge.refunded ? null : pi;
}

// manquants (facultatif) : éléments absents du colis retour, parmi 'tablette', 'chargeur', 'cable', 'sim'.
// Chacun est prélevé à son prix (chargeur 5 €, câble 5 €, carte SIM 10 € ; tablette : abonnement.js, prixManquants).
// vol (facultatif) : la tablette manque parce qu'elle a été volée, dépôt de plainte reçu (150 € et pas 200 €).
// abimee (facultatif) : revenue abîmée ; la somme à rendre d'un changement d'avis attend « Facturer la casse » (casse.js).
// retrouves (facultatif) : après un refus de la banque, éléments notés manquants qui sont finalement là. Un élément déjà
// noté manquant et absent des deux listes est un oubli : rien n'est enregistré, la somme reste due.
exports.tabletteRendue = onCall({ secrets: [STRIPE_SECRET, MAIL_MOT_DE_PASSE] }, avecHistorique('tabletteRendue', async (request) => {
  verifierAdmin(request, 'tabletteRendue');
  const { commande, manquants, retrouves } = request.data || {};
  const vol = (request.data || {}).vol === true && (manquants || []).includes('tablette');
  // Colis de retour déposé par le client puis perdu par le transporteur (3e semaine jouée, 31/12) : rien ne lui est
  // facturé. Avant, la seule façon de clore ce retour était de lui prélever la tablette.
  const perduEnRoute = (request.data || {}).perduEnRoute === true && (manquants || []).includes('tablette');
  if (typeof commande !== 'string' || !commande) throw new HttpsError('invalid-argument', 'Commande manquante.');
  if (manquants != null && (!Array.isArray(manquants) || manquants.some((m) => !regles.PRIX_MATERIEL[m]))) {
    throw new HttpsError('invalid-argument', 'Éléments manquants invalides.');
  }
  if (retrouves != null && (!Array.isArray(retrouves) || retrouves.some((m) => !regles.PRIX_MATERIEL[m]))) {
    throw new HttpsError('invalid-argument', 'Éléments retrouvés invalides.');
  }
  const ref = db.doc(`commandes/${commande}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Commande introuvable.');
  const refusRetour = statuts.refusRetourMateriel(snap.data());
  if (refusRetour) throw new HttpsError('failed-precondition', refusRetour);
  const liste = [...new Set(manquants || [])].filter((m) => regles.materielPrete(snap.data()).includes(m));
  // Casse déjà annoncée ou prélevée (possible dès le colis reçu, casse.js) : le même élément n'est pas compté deux fois.
  const cassee = (snap.get('casse') || {}).statut;
  const double = cassee && !['annulee', 'remboursee'].includes(cassee) && liste.find((m) => (snap.get('casse.elements') || []).includes(m));
  if (double) throw new HttpsError('failed-precondition', `La casse est déjà facturée pour cet élément (${regles.NOMS_MATERIEL[double]}) : annulez-la d'abord, ou décochez-le.`);
  if (perduEnRoute && !colisDeRetour(snap.data()).length) throw new HttpsError('failed-precondition', 'Aucun colis de retour sur cette commande : il ne peut pas être perdu par le transporteur.');
  const montant = perduEnRoute ? 0 : regles.montantManquants(snap.data(), liste, { vol });
  // recueLe : le matériel est chez Papote, même si le prélèvement de ce qui manque est refusé ensuite.
  const restitution = { statut: 'rendue', recueLe: Date.now(), majLe: FieldValue.serverTimestamp() };
  // Tablette arrivée après le prélèvement des 200 € (colis en route à la date limite) : remboursés d'office.
  const avant = snap.get('restitution') || {};
  const oublies = avant.statut === 'echec' ? (avant.manquants || []).filter((m) => !liste.includes(m) && !(retrouves || []).includes(m)) : [];
  if (oublies.length) {
    throw new HttpsError('failed-precondition', `Déjà noté manquant et pas encore payé : ${oublies.map((m) => regles.NOMS_MATERIEL[m]).join(', ')}. Rechargez la page, puis laissez la case cochée, ou décochez-la si c'est retrouvé.`);
  }
  // Prélèvement tenté sans résultat noté (coupure) ou noté refusé à tort : s'il est passé chez Stripe, il est rendu.
  let dejaPreleve = avant.statut === 'facturee' ? avant.paiement : null;
  if (!dejaPreleve && avant.prelevementTenteLe && snap.id.startsWith('sub_')) {
    try {
      dejaPreleve = ((await gestion.paiementDejaPasse(snap.id, snap.id, 'restitution')) || {}).id || null;
    } catch (e) {
      throw new HttpsError('unavailable', `Impossible de vérifier chez Stripe si le matériel a été prélevé (${e.message}) : réessayez.`);
    }
  }
  // Il manque quelque chose : gardé sur la somme à rendre, au lieu de tout rendre puis de prélever de nouveau.
  let garde = 0;
  if (dejaPreleve) {
    avant.paiement = dejaPreleve;
    try {
      // Prélèvement SEPA encore à la banque : pas remboursable. Le retour s'enregistre, la tâche du matin rend la somme
      // une fois arrivée (rembourserMaterielRepris).
      const pi = await stripe().paymentIntents.retrieve(avant.paiement, { expand: ['latest_charge'] });
      const charge = (typeof pi.latest_charge === 'object' && pi.latest_charge) || {};
      if (pi.status === 'processing') {
        restitution.rembourse = { statut: 'a-faire', paiement: avant.paiement, motif: 'rendue' };
      } else if (montant > 0 && !charge.disputed && montant <= charge.amount && [0, charge.amount - montant].includes(charge.amount_refunded || 0)) {
        const rendre = charge.amount - montant;
        // Déjà rendu par un essai coupé avant d'être noté : pas une deuxième fois.
        if (rendre && !charge.amount_refunded) {
          await stripe().refunds.create({ payment_intent: avant.paiement, amount: rendre, reason: 'requested_by_customer', metadata: { commande: snap.id } },
            { idempotencyKey: `restitution-rendue-${snap.id}-${rendre}` });
        }
        garde = montant;
        restitution.rembourse = { statut: 'fait', montant: rendre, garde, le: FieldValue.serverTimestamp(), paiement: avant.paiement };
      } else {
      const r = await stripe().refunds.create({ payment_intent: avant.paiement, reason: 'requested_by_customer', metadata: { commande: snap.id } },
        { idempotencyKey: `restitution-rendue-${snap.id}` });
      restitution.rembourse = { statut: 'fait', montant: r.amount, le: FieldValue.serverTimestamp(), paiement: avant.paiement };
      }
    } catch (e) {
      // Déjà rendu à la main dans Stripe, ou repris par la banque (contesté) : plus rien à rendre, le retour s'enregistre.
      const deja = e.code === 'charge_already_refunded' || /already been refunded/i.test(e.message || '');
      if (deja || gestion.repriseParLaBanque(e)) restitution.rembourse = { statut: 'fait', montant: 0, le: FieldValue.serverTimestamp(), paiement: avant.paiement, ...(deja ? { deja: true } : { conteste: true }) };
      else throw new HttpsError('unavailable', `Remboursement du matériel prélevé refusé par Stripe (${e.message}) : réessayez, ou remboursez depuis Stripe.`);
    }
  }
  // Changement d'avis : les éléments manquants sont retirés du remboursement (suiviRetour) au lieu d'être prélevés à
  // part, un refus de la banque ne bloque donc plus rien. Seul ce qui dépasse la somme à rendre est prélevé.
  // « Matériel reçu » retouché après un refus de la banque : la somme gardée la première fois compte toujours.
  const remb = snap.get('remboursement') || {};
  const apresRefus = avant.statut === 'echec';
  let aRendre = remb.statut === 'au-retour' ? remb.montant || 0 : apresRefus ? avant.retenue || 0 : 0;
  // Somme contestée, reprise par la banque : rien ne peut y être gardé, ce qui manque se prélève à part.
  if (montant > garde && aRendre && remb.statut === 'au-retour' && snap.id.startsWith('sub_')) {
    try {
      aRendre = Math.min(aRendre, await payeNonRendu(snap.id));
    } catch (e) {
      throw new HttpsError('unavailable', `Impossible de vérifier chez Stripe la somme à rendre (${e.message}) : réessayez.`);
    }
  }
  const retenue = Math.min(montant - garde, aRendre);
  const reste = montant - garde - retenue;
  if (apresRefus) for (const cle of ['manquants', 'montant', 'vol', 'retenue', 'erreur', 'paiement']) restitution[cle] = FieldValue.delete();
  // Prélèvement déjà passé (réponse de Stripe perdue, relance faite dans Stripe) : gardé s'il est du bon montant, rendu
  // sinon. Jamais deux prélèvements pour le même retour.
  let paiement = null;
  if (snap.id.startsWith('sub_') && (reste > 0 || avant.essai)) {
    try {
      const deja = await manquantsPreleves(snap.id);
      if (deja && deja.amount === reste) paiement = deja;
      else if (deja) {
        await stripe().refunds.create({ payment_intent: deja.id, reason: 'requested_by_customer', metadata: { commande: snap.id } },
          { idempotencyKey: `manquants-rendus-${deja.id}` });
      }
    } catch (e) {
      throw new HttpsError('unavailable', `Impossible de vérifier chez Stripe ce qui a déjà été prélevé (${e.message}) : réessayez.`);
    }
  }
  if (perduEnRoute) Object.assign(restitution, { manquants: liste, montant: 0, perduEnRoute: true });
  if (montant > 0) {
    restitution.manquants = liste;
    restitution.montant = montant;
    if (vol) restitution.vol = true;
    if (retenue) restitution.retenue = retenue;
  }
  if (reste > 0) {
    // Le numéro de l'essai et la somme dans la clé : Stripe redonne pendant 24 h la même réponse, refus compris, à la même clé.
    restitution.essai = apresRefus ? (avant.essai || 0) + 1 : 1;
    try {
      paiement = paiement || await preleverMateriel(snap.id, reste,
        `Papote : matériel non rendu (${liste.map((m) => regles.NOMS_MATERIEL[m]).join(', ')})`,
        `manquants-${snap.id}-${liste.join('-')}-${reste}-${restitution.essai}`, { manquants: snap.id });
      restitution.paiement = paiement.id;
    } catch (e) {
      restitution.statut = 'echec';
      restitution.erreur = e.message;
    }
  }
  // Tablette déclarée en panne puis abonnement arrêté (2e et 4e passes, 10/12) : elle revient pour de bon, aucune nouvelle ne
  // partira. Sans cela, la commande restait « en panne, retour attendu » (admin, chat d'aide, families/{fid}.fin) et
  // l'admin proposait encore « Ancienne reçue : envoyer la nouvelle ».
  const remp = snap.get('remplacement');
  const finPanne = remp && remp.statut === 'attente-retour'
    ? { remplacement: { ...remp, statut: 'sans-suite', annuleLe: Date.now(), annulePar: 'tablette rendue à l\'arrêt' } } : {};
  // Manquants plus chers que la somme à rendre, et reste refusé par la banque : il n'y a plus rien à rembourser.
  // Après un refus, tout est réglé : suiviRetour rend ce qui n'est plus retenu (élément retrouvé) et écrit au client.
  const finRemboursement = retenue && restitution.statut === 'echec'
    ? { remboursement: { statut: 'fait', montant: 0, le: FieldValue.serverTimestamp() } }
    : aRendre && remb.statut !== 'au-retour' ? { remboursement: { statut: 'au-retour', montant: aRendre } } : {};
  if ((request.data || {}).abimee === true && !perduEnRoute && !regles.materielOffert(snap.data()) && restitution.statut === 'rendue' && aRendre > retenue
    && liste.length < regles.materielPrete(snap.data()).length) restitution.abimeeLe = Date.now();
  await ref.set({ restitution, ...finPanne, ...finRemboursement }, { merge: true });
  // Carte SIM pas revenue (2e passe, 10/12) : la ligne reste payée et utilisable par qui a la carte. Elle passe
  // « suspendue » (à suspendre puis résilier chez l'opérateur, comme la carte d'une tablette perdue) et quitte la
  // tablette, qui ne repartira pas chez un autre client avec une carte qu'elle n'a plus.
  if (liste.includes('sim')) {
    try {
      const fiches = await db.collection('stock').where('commande', '==', snap.id).get();
      for (const t of fiches.docs.filter((x) => x.get('simId'))) {
        // Partie avec la tablette perdue : si elle est retrouvée, sa carte la suit (perdreSim).
        if (liste.includes('tablette')) await gestion.perdreSim(t.id, request.auth.token.email || 'admin');
        else await gestion.enregistrerSim(t.get('simId'), { statut: 'suspendue', tablette: null }, request.auth.token.email || 'admin');
        // Notée « Perdue » par l'admin juste après : son ordre de verrouillage passe par cette carte, pas encore à arrêter
        // chez l'opérateur (gestion.js perdreSim).
        if (liste.includes('tablette') && t.get('fid')) await db.doc(`sims/${t.get('simId')}`).update({ attendVerrou: { tablette: t.id, le: Date.now() } });
      }
    } catch (e) {
      logger.warn(`Commande ${snap.id} : carte SIM non rendue pas suspendue dans le stock (${e.message}) : à faire dans Stock, Cartes SIM.`);
    }
  }
  return { ok: restitution.statut === 'rendue', montant, ...(retenue ? { retenue } : {}), erreur: restitution.statut === 'echec' ? restitution.erreur : null };
}));

// Lien de l'étiquette de retour prépayée (Mondial Relay, Sendcloud...) : envoyé au client par commandeModifiee.
exports.etiquetteRetour = onCall(async (request) => {
  verifierAdmin(request, 'etiquetteRetour');
  await verifierFiche(request, 'etiquetteRetour');
  const { commande, lien } = request.data || {};
  if (typeof commande !== 'string' || !commande) throw new HttpsError('invalid-argument', 'Commande manquante.');
  if (typeof lien !== 'string' || !/^https:\/\/\S{4,500}$/.test(lien.trim())) {
    throw new HttpsError('invalid-argument', 'Le lien doit commencer par https://');
  }
  const ref = db.doc(`commandes/${commande}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Commande introuvable.');
  if (!chezLeProche(snap.get('restitution'))) {
    throw new HttpsError('failed-precondition', "Aucune tablette n'est attendue pour cette commande.");
  }
  await ref.update({ 'restitution.etiquette': lien.trim(), 'restitution.etiquetteLe': FieldValue.serverTimestamp() });
  return { ok: true };
});

// Les déclencheurs Firestore écoutent la base BASE_FIRESTORE et tournent dans sa région (base.js, .env).
const { REGION_FIRESTORE, BASE_FIRESTORE } = base;

exports.nouvelleFamille = onDocumentCreated({ document: 'families/{fid}', database: BASE_FIRESTORE, region: REGION_FIRESTORE }, async (event) => {
  const ref = event.data.ref;
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.get('abonnement')) return;
    tx.update(ref, {
      abonnement: { statut: 'aucun', majLe: FieldValue.serverTimestamp() },
    });
  });
});

exports.nouveauMembre = onDocumentCreated(
  { document: 'families/{fid}/members/{uid}', database: BASE_FIRESTORE, region: REGION_FIRESTORE, secrets: [STRIPE_SECRET, MAIL_MOT_DE_PASSE] },
  async (event) => {
    const membre = event.data.data();
    const { fid, uid } = event.params;
    // Famille préparée à la commande, encore sans responsable : ce premier proche le devient (famille-preparee.js).
    if (membre.role === 'famille' && await famillePreparee.proprietaire(fid, uid)) {
      logger.info(`Famille préparée ${fid} : ${uid} en devient responsable.`);
      return;
    }
    // Tablette entrée juste après que la famille a reçu son nom : sa fiche le prend aussi.
    if (membre.role === 'tablette') {
      await famillePreparee.nomDeLaTablette(fid, uid);
      // Son numéro (carte SIM) tout de suite, pas le lendemain matin : voir gestion.js, numeroALArrivee.
      if (!membre.telephone) {
        await require('./gestion').numeroALArrivee(fid, uid)
          .catch((e) => logger.warn(`Famille ${fid}, tablette ${uid} : numéro non recopié à l'arrivée`, e.message));
      }
      return;
    }
    if (membre.status === 'pending') {
      await prevenirDemande(fid, uid, membre);
      return;
    }
    if (membre.role !== 'famille' || !membre.email) return;
    const fam = await db.doc(`families/${fid}`).get();
    if (!fam.exists) return;
    if (fam.get('createdBy') !== uid) {
      // Plus de notification « X a rejoint la famille » aux responsables (Tanguy, 10/12 : « rien à faire de votre côté »,
      // c'était du bruit) ; l'arrivée reste dans la cloche de l'appli.
      // Celui qui a payé la commande de cette famille arrive après l'installation : responsable (B1).
      // Seulement la commande EN COURS de la famille (passe sécurité lot v, 10/12) : avec une vieille commande (abonnement
      // arrêté puis repris par un autre), l'ancien payeur retiré qui revenait redevenait responsable et « celui qui paie »,
      // que personne ne pouvait plus retirer, alors qu'il ne payait plus rien.
      const enCours = [fam.get('abonnement.stripeSubscriptionId'), fam.get('installation.commande')].filter(Boolean);
      const payee = await db.collection('commandes').where('fid', '==', fid).where('email', '==', membre.email.toLowerCase()).limit(10).get();
      const courante = payee.docs.some((c) => enCours.includes(c.id)
        || (c.get('offerte') && fam.get('abonnement.statut') === 'offert'));
      if (courante) await promouvoirPayeur(fid, membre.email);
      return;
    }
    // Secours seulement : la commande se relie normalement par la tablette (n° de série du jumelage,
    // gestion.js appliquerJumelage), car celui qui installe n'est pas forcément celui qui a payé. L'e-mail ne
    // sert que s'il désigne une seule commande pas encore reliée et dont aucune tablette installée n'est connue.
    const commandes = await db.collection('commandes')
      .where('email', '==', membre.email.toLowerCase()).where('fid', '==', null).limit(2).get();
    if (commandes.size !== 1) return;
    const id = commandes.docs[0].id;
    const tablettes = await db.collection('stock').where('commande', '==', id).get();
    if (tablettes.docs.some((t) => t.get('serieAndroid'))) return;
    await appliquer(fid, id);
  });

// Quelqu'un demande à rejoindre la famille (fiche « pending ») : les responsables (createdBy + admins)
// reçoivent une notification, ou un e-mail si elle n'atteint aucun téléphone, une seule fois
// (limites/demande-{fid}-{uid}, créé une fois).
// Notification : { type: 'demande' } pour l'app web (sw.js) ; l'app Android ne connaît que « alerte ».
async function prevenirDemande(fid, uid, membre) {
  try {
    await db.doc(`limites/demande-${fid}-${uid}`).create({ le: FieldValue.serverTimestamp(), fid, uid });
  } catch (e) {
    if (e.code === 6) return; // déjà prévenu (événement renvoyé)
    throw e;
  }
  const fam = await db.doc(`families/${fid}`).get();
  if (!fam.exists) return;
  const responsables = await responsablesActifs(db, fid, fam.data(), { sauf: uid, logger });
  if (!responsables.length) {
    // Famille préparée où celui qui a payé n'est pas encore entré (famille-preparee.js, estLePayeur) : lui seul peut
    // accepter. Il est prévenu à l'adresse de sa commande, par un bouton qui le connecte directement.
    const f = fam.data();
    const payeur = emailValide(f.proprietaireEmail);
    if (!payeur || f.createdBy || !(f.installation && f.installation.preparee && f.installation.commande)) return;
    try {
      const commande = (await db.doc(`commandes/${f.installation.commande}`).get()).data();
      await envoyerMail(payeur, mail.demandeRejoindre({
        prenom: membre.name, email: membre.email, famille: f.nomAChoisir ? null : f.name, lien: await lienDirectPayeur(commande),
      }));
    } catch (e) {
      logger.error(`Demande ${fid}/${uid} : prévenir celui qui a payé`, e.message);
    }
    return;
  }
  const prenom = membre.name || 'Quelqu\'un';
  const titre = `${prenom} veut rejoindre la famille`;
  const texte = 'Touchez pour accepter ou refuser';
  const pousses = await Promise.allSettled([
    push.envoyer(db, fid, responsables, { type: 'demande', titre, texte, fid }, 86400, { websSeulement: true, secoursParMail: true }),
    push.envoyer(db, fid, responsables, { type: 'alerte', titre, texte, fid, voir: 'membres' }, 86400, { natifsSeulement: true, secoursParMail: true }),
  ]);
  pousses.filter((r) => r.status === 'rejected').forEach((r) => logger.error(`Demande ${fid}/${uid} : prévenir les responsables`, r.reason));
  // L'e-mail seulement si la notification n'a atteint aucun téléphone, comme pour les alertes (règle de Tanguy,
  // 03/12 ; passe « qui reçoit quoi », 09/12 : avant, chaque responsable recevait les deux pour la même demande).
  // La demande reste de toute façon affichée dans l'appli jusqu'à la réponse.
  // Notification partie : rien ne dit qu'elle a été vue (vieux navigateur, appli jamais rouverte). Si la demande attend
  // encore dans 10 minutes, l'e-mail part quand même, une fois (demande-relance.js ; Tanguy 14/12, « j'ai rien reçu »).
  if (pousses.some((r) => r.status === 'fulfilled' && r.value > 0)) {
    await db.doc(`limites/demande-${fid}-${uid}`).update({ relance: Date.now() + require('./demande-relance').DELAI_MS })
      .catch((e) => logger.warn(`Demande ${fid}/${uid} : relance par e-mail non notée`, e.message));
    return;
  }
  const comptes = await Promise.all(responsables.map((r) => admin.auth().getUser(r).catch(() => null)));
  const contenu = mail.demandeRejoindre({ prenom: membre.name, email: membre.email, famille: require('./nom-famille').nomDonne(fam), lien: `${APPLI_FAMILLE}?famille=${encodeURIComponent(fid)}&voir=membres` });
  (await Promise.allSettled(comptes.filter((c) => c && c.email).map((c) => envoyerMail(c.email, contenu)))).filter((r) => r.status === 'rejected')
    .forEach((r) => logger.error(`Demande ${fid}/${uid} : e-mail aux responsables`, r.reason));
}

// Où en est la famille pour un e-mail à un nouveau proche (3e passe « états de transition », 10/12) : 'arrete' (abonnement
// arrêté, décès ou tablette à rendre : families/{fid}.fin, colis-famille.js), 'attente' (tablette pas encore arrivée :
// families/{fid}.colis), sinon null.
function momentFamille(f) {
  if (!f) return null;
  const etat = f.fin && f.fin.etat;
  if ((f.abonnement && f.abonnement.statut === 'resilie') || etat === 'deces' || etat === 'retour') return 'arrete';
  if (f.colis && f.colis.etape) return 'attente';
  return null;
}

// « Bienvenue dans la famille de … » : 10 par jour et par famille (audit sécurité 11/11, L8, A28). Deux comptes complices
// qui entrent, sortent et rentrent ne vident plus le quota Brevo ; au-delà, la personne entre quand même, sans e-mail.
const BIENVENUES_PAR_JOUR = 10;
async function bienvenuePermise(fid) {
  const jour = quotaCourriels.jourParis(Date.now());
  const ref = db.doc(`limites/bienvenue-${fid}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const n = snap.exists && snap.get('jour') === jour ? snap.get('n') || 0 : 0;
    if (n >= BIENVENUES_PAR_JOUR) return false;
    tx.set(ref, { jour, n: n + 1 });
    return true;
  });
}

// Demande acceptée par un responsable (fiche « pending » → active) : la personne le sait par e-mail (2026-10-30),
// car elle a pu fermer l'appli en attendant. Un refus supprime la fiche : rien n'est envoyé.
exports.membreAccepte = onDocumentUpdated(
  { document: 'families/{fid}/members/{uid}', database: BASE_FIRESTORE, region: REGION_FIRESTORE, secrets: [MAIL_MOT_DE_PASSE] },
  async (event) => {
    const avant = event.data.before.data();
    const apres = event.data.after.data();
    if (avant.status !== 'pending' || apres.status === 'pending' || !apres.email) return;
    const fam = await db.doc(`families/${event.params.fid}`).get();
    if (!fam.exists) return;
    try {
      if (!(await bienvenuePermise(event.params.fid))) {
        logger.warn(`Famille ${event.params.fid} : plus de ${BIENVENUES_PAR_JOUR} « Bienvenue » aujourd'hui, pas d'e-mail pour ${event.params.uid}`);
        return;
      }
      await envoyerMail(apres.email, mail.demandeAcceptee({ prenom: apres.name, famille: require('./nom-famille').nomDonne(fam), lien: APPLI_FAMILLE, moment: momentFamille(fam.data()) }));
    } catch (e) {
      logger.error(`Demande ${event.params.fid}/${event.params.uid} : e-mail « acceptée » non parti`, e.message);
    }
  });

// Proche retiré de la famille par un responsable : un e-mail neutre (retrait-proche.js). Rien quand il part de lui-même.
// Dans tous les cas, son anniversaire ajouté tout seul quitte l'agenda (oublierAnniversaire).
exports.procheRetire = onDocumentDeletedWithAuthContext(
  { document: 'families/{fid}/members/{uid}', database: BASE_FIRESTORE, region: REGION_FIRESTORE, secrets: [MAIL_MOT_DE_PASSE] },
  async (event) => {
    const fiche = event.data && event.data.exists ? event.data.data() : null;
    try {
      await require('./retrait-proche').oublierTelephones({ db, fid: event.params.fid, uid: event.params.uid });
    } catch (e) {
      logger.warn(`Famille ${event.params.fid} : téléphones de ${event.params.uid} non oubliés`, e.message);
    }
    // Son anniversaire ajouté tout seul quitte l'agenda de la famille, qu'il parte, soit retiré ou supprime son compte.
    try {
      await require('./retrait-proche').oublierAnniversaire({ db, fid: event.params.fid, uid: event.params.uid, fiche, increment: FieldValue.increment });
    } catch (e) {
      logger.warn(`Famille ${event.params.fid} : anniversaire de ${event.params.uid} non retiré`, e.message);
    }
    try {
      await require('./retrait-proche').oublierInvitation({ db, fid: event.params.fid, fiche, le: Date.parse(event.time) || Date.now() });
    } catch (e) {
      logger.error(`Famille ${event.params.fid} : invitation de ${event.params.uid} non effacée`, e.message);
    }
    try {
      await require('./retrait-proche').oublierSesInvitations({ db, fid: event.params.fid, uid: event.params.uid, fiche, auteur: event.authId, le: Date.parse(event.time) || Date.now() });
    } catch (e) {
      logger.error(`Famille ${event.params.fid} : invitations faites par ${event.params.uid} non effacées`, e.message);
    }
    try {
      await require('./retrait-proche').surSuppression({
        db, fid: event.params.fid, uid: event.params.uid, fiche, auteur: event.authId, typeAuteur: event.authType,
        envoyer: envoyerMail, mail, logger,
      });
    } catch (e) {
      logger.error(`Famille ${event.params.fid} : e-mail « retiré de la famille » non parti pour ${event.params.uid}`, e.message);
    }
  });

// ---------- Envoi de la tablette ----------

// Le tableau de bord admin note le départ du colis : { commande, suivi } (numéro Mondial Relay).
// Corriger un numéro déjà saisi renvoie l'e-mail avec le bon lien.
// { commande, mainPropre: true } : tablette remise en main propre par Tanguy (A1, 2026-10-27) : pas de colis,
// reçue le jour même, les 30 jours pour changer d'avis et le premier prélèvement partent d'aujourd'hui.
exports.tabletteEnvoyee = onCall(avecHistorique('tabletteEnvoyee', async (request) => {
  verifierAdmin(request, 'tabletteEnvoyee');
  const { commande, mainPropre } = request.data || {};
  const suivi = livraison.normaliserSuivi((request.data || {}).suivi);
  if (typeof commande !== 'string' || !commande) throw new HttpsError('invalid-argument', 'Commande manquante.');
  if (!suivi && mainPropre !== true) throw new HttpsError('invalid-argument', 'Numéro de suivi invalide.');
  const ref = db.doc(`commandes/${commande}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Commande introuvable.');
  const refusEnvoi = statuts.refusEnvoi(snap.data(), { mainPropre: mainPropre === true });
  if (refusEnvoi) throw new HttpsError('failed-precondition', refusEnvoi);
  const fiches = await db.collection('stock').where('commande', '==', commande).get();
  const simIds = [...new Set(fiches.docs.map((d) => d.get('simId')).filter(Boolean))];
  const lignes = Object.fromEntries(await Promise.all(simIds.map(async (id) => [id, (await db.doc(`sims/${id}`).get()).data() || null])));
  const refusSim = statuts.refusEnvoiSansSim(snap.data(), fiches.docs.map((d) => d.data()), lignes);
  if (refusSim) {
    // L'écran où le régler, en lien sous le message de l'admin (gestion-api.js lienErreur, Tanguy 05/12).
    const reliee = fiches.docs.find((d) => ['en-stock', 'preparee', 'envoyee'].includes(d.get('etat')));
    const details = !reliee ? undefined : reliee.get('simId') ? { simId: reliee.get('simId') } : { tablette: reliee.id };
    throw new HttpsError('failed-precondition', refusSim, details);
  }
  // Carte testée par la tablette elle-même (« Installer la carte SIM », 13/11) : sinon la famille la reçoit sans internet.
  if (snap.get('formule') !== 'wifi') {
    const t = fiches.docs.map((d) => d.data()).find((x) => ['en-stock', 'preparee', 'envoyee'].includes(x.etat));
    const refusTest = t ? simInstallation.refusSimNonTestee(t, t.simId ? lignes[t.simId] : null) : '';
    if (refusTest) throw new HttpsError('failed-precondition', refusTest);
  }
  // Numéro T-… lu sur la tablette mise dans le carton (A14-4) : deux colis préparés en même temps ne
  // s'échangent pas (la tablette entre seule dans la famille de SA commande).
  const refusTablette = statuts.refusAutreTablette((request.data || {}).tablette, fiches.docs.map((d) => d.data()));
  if (refusTablette) throw new HttpsError('failed-precondition', refusTablette);
  // Relu au moment d'écrire : une commande annulée (ou en train de l'être) entre-temps ne part plus (01/01).
  const noter = (champs) => db.runTransaction(async (tx) => {
    const c = (await tx.get(ref)).data() || {};
    const refus = statuts.refusEnvoi(c, { mainPropre: mainPropre === true });
    if (refus) throw new HttpsError('failed-precondition', refus);
    tx.update(ref, champs(c));
  });
  if (mainPropre === true) {
    const maintenant = Date.now();
    await noter(() => ({
      expedition: 'envoyee', remise: 'main-propre', suivi: FieldValue.delete(),
      envoyeeLe: Timestamp.fromMillis(maintenant), rappels: snap.get('rappels') || 0,
      'preparation.recuLe': maintenant, 'preparation.recuPar': 'remise en main propre',
    }));
    return { ok: true, lien: null };
  }
  await noter((c) => ({
    expedition: 'envoyee',
    suivi,
    envoyeeLe: c.envoyeeLe || FieldValue.serverTimestamp(),
    rappels: c.rappels || 0,
  }));
  return { ok: true, lien: livraison.lienSuivi(suivi, snap.get('livraison.cp')) };
}));

// Colis parti (ou numéro corrigé) : e-mail au client avec le lien de suivi.
// Écrit par tabletteEnvoyee ou par outils/admin/abonnements.bat envoyee.
// Aussi : tablette attendue (e-mails de retour), étiquette ajoutée, tablette revenue (remboursement).
exports.commandeModifiee = onDocumentUpdated(
  { document: 'commandes/{id}', database: BASE_FIRESTORE, region: REGION_FIRESTORE, secrets: [MAIL_MOT_DE_PASSE, STRIPE_SECRET] },
  async (event) => {
    const avant = event.data.before.data();
    const apres = event.data.after.data();
    // D'abord l'étape du colis recopiée sur la famille (appli des proches : « en préparation », « en route »…).
    await require('./colis-famille').recopier(db, avant, apres, FieldValue.delete())
      .catch((e) => logger.warn(`Commande ${event.params.id} : étape du colis non recopiée sur la famille`, e.message));
    await mailEnvoi(event, avant, apres);
    await tabletteRepartie(event, avant.remplacement || {}, apres);
    await tabletteAuDepart(event, avant, apres);
    if (apres.expedition === 'annulee' && avant.expedition === 'a-preparer') {
      await gestion.etiquetteDAnnulee(event.params.id).catch((e) => logger.error(`Commande ${event.params.id} : étiquette d'envoi pas annulée`, e.message));
    }
    if (reglesFamille.commandeRelie(avant, apres)) await relierTablette(event.params.id, null, event);
    await adresseCorrigee(event, avant, apres);
    await debutApresReception(event, avant, apres);
    await suiviRetour(event, avant.restitution || {}, apres.restitution || {}, apres);
  });

// Tablette remise en main propre : si elle affiche déjà son code, elle entre dans sa famille préparée tout de suite
// (famille-preparee.js, jumelerCommande). Avant, elle attendait son code suivant, jusqu'à 15 min (T-003 le 05/12).
// Pas pour un colis : la tablette voyage dans le carton (allumée pendant la préparation, elle reste hors famille).
// Heure du passage « envoyee » : celle du serveur.
async function tabletteAuDepart(event, avant, apres) {
  // Statut « chez Papote » : commande annulée avant l'arrivée (la tablette quitte la famille), ou colis noté déposé
  // alors qu'elle est déjà allumée chez le client.
  if (apres.fid && apres.tabletteEntreeLe && !apres.tabletteRelieeLe && avant.expedition !== apres.expedition) {
    await gestion.suivreChezPapote(apres.fid)
      .catch((e) => logger.error(`Commande ${event.params.id} : statut « chez Papote » non suivi`, e.message));
    return;
  }
  if (apres.expedition !== 'envoyee' || avant.expedition === 'envoyee' || apres.remise !== 'main-propre') return;
  if (!apres.famillePreparee || apres.tabletteRelieeLe) return;
  const ecrite = event.data.after.updateTime;
  try {
    await famillePreparee.jumelerCommande(event.params.id, {
      maintenant: ecrite && ecrite.toMillis ? ecrite.toMillis() : Date.now(),
    });
  } catch (e) {
    logger.error(`Commande ${event.params.id} : tablette non reliée au départ du colis (elle le sera à son prochain code)`, e.message);
  }
}

// Adresse e-mail de la commande corrigée (faute de frappe à la commande) : les e-mails perdus de l'ancienne adresse
// quittent « À faire » et mailErreur s'efface (courriels-perdus.js).
async function adresseCorrigee(event, avant, apres) {
  if (!avant.email || avant.email === apres.email) return;
  try {
    await courrielsPerdus.adresseCorrigee(db, event.params.id, avant.email, logger);
    if (apres.mailErreur) await event.data.after.ref.update({ mailErreur: FieldValue.delete(), mailErreurLe: FieldValue.delete() });
  } catch (e) {
    logger.warn(`Commande ${event.params.id} : e-mails perdus de l'ancienne adresse non réglés`, e.message);
  }
  // Corrigée dans l'admin (adresse-client.js) : la confirmation, jamais reçue, repart à la bonne adresse, avec son bouton.
  const le = (c) => (c.emailCorrige && c.emailCorrige.le) || null;
  if (!le(apres) || le(avant) === le(apres)) return;
  try {
    await envoyerMail(apres.email, mail.commandeConfirmee(await infosConfirmation(apres, apres.code ? regles.afficherCode(apres.code) : null)));
  } catch (e) {
    logger.error(`Commande ${event.params.id} : confirmation non partie à l'adresse corrigée`, e.message);
    await event.data.after.ref.update({ mailErreur: e.message });
  }
}

// Tablette partie : le premier mois commence à la réception (estimée à l'envoi + 3 jours, puis recalée sur
// la vraie date dès qu'on la connaît : preparation.recuLe). Le premier prélèvement tombe à la fin des
// 30 jours pour changer d'avis (même date que limiteRetractation), pas avant.
async function debutApresReception(event, avant, apres) {
  if (!apres.envoyeeLe || !apres.stripeCustomerId || (apres.retractation && !avant.envoyeeLe)) return;
  const recue = regles.receptionDe(apres);
  if (avant.envoyeeLe && (recue == null || recue === regles.receptionDe(avant))) return;
  const fin = regles.limiteRetractation(apres.creeLe && apres.creeLe.toMillis(), apres.envoyeeLe.toMillis(), recue);
  if (fin <= Date.now() + 60 * 60 * 1000) return;
  try {
    const abo = await stripe().subscriptions.retrieve(event.params.id);
    // Arrêt déjà demandé : sa date ne bouge pas. Un premier prélèvement avancé avant elle s'ajouterait au dernier mois.
    if (abo.cancel_at) return;
    // Un mois déjà prélevé : rien à recaler. Sinon, « trial » jusqu'à la date voulue (Stripe y recale aussi le
    // début des mois, billing_cycle_anchor).
    const premier = regles.premierPrelevementDe(abo, Date.now());
    if (!premier || Math.abs(premier - fin) < 60 * 60 * 1000) return;
    await stripe().subscriptions.update(event.params.id, { trial_end: Math.ceil(fin / 1000), proration_behavior: 'none' });
  } catch (e) {
    logger.error(`Commande ${event.params.id} : début de l'abonnement non recalé`, e.message);
  }
}

async function mailEnvoi(event, avant, apres) {
  if (apres.expedition !== 'envoyee' || !apres.email) return;
  // Partie et annulée en même temps (annulerSurDemande) : pas de « votre tablette est en route ».
  if (apres.retractation && avant.expedition !== 'envoyee') return;
  // Colis repris puis redéposé avec le même numéro (gestionReprendreColis) : le client a déjà son e-mail.
  const dejaDit = apres.colisRepris && apres.colisRepris.mailSuivi;
  if (dejaDit && dejaDit === (apres.remise === 'main-propre' ? 'main-propre' : apres.suivi)) return;
  // Remise en main propre (A1) : « votre tablette est chez vous », une fois, sans lien de suivi.
  if (apres.remise === 'main-propre') {
    if (avant.remise === 'main-propre' || apres.mailEnvoiLe) return;
    try {
      await envoyerMail(apres.email, mail.tabletteRemise({ nom: apres.nom, code: apres.code ? regles.afficherCode(apres.code) : null, formule: apres.formule, lien: await lienDirectPayeur(apres).catch(() => null) }));
      await event.data.after.ref.update({ mailEnvoiLe: FieldValue.serverTimestamp(), mailErreur: FieldValue.delete() });
    } catch (e) {
      logger.error(`Commande ${event.params.id} : e-mail de remise non parti`, e.message);
      await event.data.after.ref.update({ mailErreur: e.message });
    }
    return;
  }
  if (!apres.suivi) return;
  if (avant.expedition === 'envoyee' && avant.suivi === apres.suivi) return;
  // « Colis déposé » en un toucher (24/12) : l'admin montre « Annuler » quelques secondes. L'e-mail « en route » attend
  // la fin de ce délai, ici côté serveur (même si l'admin est fermé), puis ne part que si le colis est toujours déposé.
  if (!(await toujoursDepose(event.data.after.ref, apres))) return;
  const relais = apres.livraison && apres.livraison.transporteur ? apres.livraison : null;
  try {
    await envoyerMail(apres.email, mail.colisParti({
      nom: apres.nom, suivi: apres.suivi, relais, formule: apres.formule,
      lien: livraison.lienSuivi(apres.suivi, relais && relais.cp),
    }));
    await event.data.after.ref.update({ mailEnvoiLe: FieldValue.serverTimestamp(), mailErreur: FieldValue.delete() });
  } catch (e) {
    logger.error(`Commande ${event.params.id} : e-mail d'envoi non parti`, e.message);
    await event.data.after.ref.update({ mailErreur: e.message });
  }
}

// Délai d'« Annuler » après « Colis déposé » (admin : 8 s visibles, 2,5 s au plus pour l’afficher) ; PAPOTE_DELAI_MAIL_ENVOI le règle pour les essais.
const DELAI_MAIL_ENVOI_MS = 20_000;
async function toujoursDepose(ref, apres) {
  const delai = process.env.PAPOTE_DELAI_MAIL_ENVOI != null ? Number(process.env.PAPOTE_DELAI_MAIL_ENVOI) : DELAI_MAIL_ENVOI_MS;
  if (delai > 0) await new Promise((r) => { setTimeout(r, delai); });
  const c = (await ref.get()).data() || {};
  // Même dépôt : un « Annuler » puis un nouveau dépôt pendant l'attente change envoyeeLe, et c'est ce nouveau dépôt
  // qui envoie (un seul e-mail).
  const le = (x) => (x && x.toMillis ? x.toMillis() : x || null);
  return c.expedition === 'envoyee' && c.suivi === apres.suivi && le(c.envoyeeLe) === le(apres.envoyeeLe);
}

// Tablette réparée ou de remplacement, « Colis déposé » : e-mail au client, une fois par colis (« Elle est encore chez
// moi » puis un nouveau dépôt ne le renvoie pas, sauf avec un autre numéro de suivi).
async function tabletteRepartie(event, avant, apres) {
  const r = apres.remplacement || {};
  if (!r.renvoyeeLe || avant.renvoyeeLe || !r.nouvelle || !apres.email) return;
  const etiquette = apres.etiquettes && apres.etiquettes.remplacement;
  const suivi = etiquette && etiquette.pour === r.nouvelle ? etiquette.suivi || null : null;
  if (r.mailDepart && r.mailDepart === (suivi || 'sans-suivi')) return;
  const relais = apres.livraison && apres.livraison.transporteur ? apres.livraison : null;
  try {
    await envoyerMail(apres.email, mail.tabletteRepartie({
      nom: apres.nom, reparee: r.statut === 'reparation', suivi, relais, formule: apres.formule, lien: suivi ? livraison.lienSuivi(suivi, relais && relais.cp) : null,
    }));
    await event.data.after.ref.update({ 'remplacement.mailDepart': suivi || 'sans-suivi' });
  } catch (e) {
    logger.error(`Commande ${event.params.id} : e-mail « tablette repartie » non parti`, e.message);
    await event.data.after.ref.update({ mailErreur: e.message });
  }
}

// « X a résilié son abonnement » à Papote, avec le suivi du colis de retour s'il existe déjà.
async function avisResiliation(id, c, retractation) {
  const retour = (c.etiquettes && c.etiquettes.retour) || {};
  try {
    await envoyerMail(EMAIL_PAPOTE, mail.resiliation({
      nom: c.nom, email: c.email, code: c.code ? regles.afficherCode(c.code) : null, commande: id, retractation,
      suivi: retour.suivi || null, lienSuivi: retour.lienSuivi || null, impaye: c.arretAnnulable === true,
    }));
  } catch (e) {
    logger.error(`Commande ${id} : avis de résiliation non parti`, e.message);
  }
}

// Colis parti mais pas encore retiré par le client (ni remis en main propre, ni tablette entrée dans la famille).
function colisPasRetire(c) {
  return c.expedition === 'envoyee' && c.remise !== 'main-propre' && !(c.preparation && c.preparation.recuLe)
    && !require('./famille-preparee').regles.tabletteDansLaFamille(c);
}

async function suiviRetour(event, rAvant, r, c) {
  const ref = event.data.after.ref;
  const id = event.params.id;
  const retractation = c.remboursement && c.remboursement.statut === 'au-retour' ? c.remboursement.montant : null;

  // Tablette attendue : le client reçoit le mode d'emploi tout de suite. Le QR code de retour n'est créé que
  // quand il touche « Je renvoie la tablette » dans l'appli (renvoyerTablette) : il le reçoit alors par e-mail
  // (plus bas), et Papote un second avis avec le suivi du colis.
  // Commande annulée pendant que le colis roule (Tanguy, 10/12) : le client n'a pas encore la tablette. Le mode
  // d'emploi du retour attend le retrait du colis (preparation.recuLe, suivi Mondial Relay) ; la date limite repart
  // de ce jour-là. Colis jamais retiré : il revient seul chez Papote (« Matériel reçu »), aucun e-mail de retour.
  if (r.statut === 'attendue' && rAvant.statut !== 'attendue' && !r.mailLe && colisPasRetire(c)) {
    await ref.update({ 'restitution.mailAuRetrait': true });
    await avisResiliation(id, c, retractation);
  } else if (r.statut === 'attendue' && r.mailAuRetrait && !r.mailLe && c.expedition !== 'annulee' && !colisPasRetire(c)) {
    const avant = Math.max(r.avant ? r.avant.toMillis() : 0, regles.limiteRestitution(Date.now(), { deces: c.motif === 'deces' }));
    await ref.update({ 'restitution.mailLe': FieldValue.serverTimestamp(), 'restitution.avant': versTimestamp(avant) });
    if (c.email && !r.etiquette) {
      try {
        await envoyerMail(c.email, mail.retourTablette({ compte: carteAttendue.compteDe(c), nom: c.nom, formule: c.formule, avant, retractation, montant: regles.penaliteRestitution(c), deces: c.motif === 'deces' }));
      } catch (e) {
        logger.error(`Commande ${id} : e-mail de retour non parti`, e.message);
      }
    }
  } else if (r.statut === 'attendue' && rAvant.statut !== 'attendue' && !r.mailLe) {
    await ref.update({ 'restitution.mailLe': FieldValue.serverTimestamp() });
    await avisResiliation(id, c, retractation);
    if (c.email && !r.etiquette) {
      try {
        await envoyerMail(c.email, mail.retourTablette({ compte: carteAttendue.compteDe(c), nom: c.nom, formule: c.formule, avant: r.avant.toMillis(), retractation, montant: regles.penaliteRestitution(c), deces: c.motif === 'deces' }));
      } catch (e) {
        logger.error(`Commande ${id} : e-mail de retour non parti`, e.message);
      }
    }
  }

  const finDeContrat = ['attendue', 'echec', 'facturee'].includes(r.statut);
  if (r.etiquette && r.etiquette !== rAvant.etiquette && finDeContrat && !r.avisLe) {
    await ref.update({ 'restitution.avisLe': FieldValue.serverTimestamp() });
    await avisResiliation(id, c, retractation);
  }

  // Un e-mail par retour : le premier, puis le second si la famille veut le QR code ET le bon. Le second devenu le retour
  // de la commande une fois déposé (gestion.js, retoursDoubles) : déjà envoyé.
  const autreAvant = (rAvant.autre || {}).etiquette;
  const nouveau = r.etiquette && r.etiquette !== rAvant.etiquette && r.etiquette !== autreAvant ? r
    : r.autre && r.autre.etiquette !== autreAvant ? r.autre : null;
  if (nouveau && c.email) {
    try {
      await envoyerMail(c.email, mail.etiquetteRetour({
        compte: carteAttendue.compteDe(c), nom: c.nom, formule: c.formule, lien: nouveau.qr || nouveau.etiquette, qr: !!nouveau.qr, demande: !!r.parFamille || nouveau === r.autre, avant: r.avant ? r.avant.toMillis() : null,
        fin: finDeContrat, retractation, montant: regles.penaliteRestitution(c),
        preleve: r.statut === 'facturee' ? regles.penaliteRestitution(c) : null, deces: finDeContrat && c.motif === 'deces',
      }));
    } catch (e) {
      logger.error(`Commande ${id} : étiquette de retour non envoyée`, e.message);
      await ref.update({ 'restitution.mailErreur': e.message });
    }
  }

  // Tablette revenue, mais le prélèvement des éléments manquants a été refusé : le client le sait, et Papote aussi.
  if (r.statut === 'echec' && rAvant.statut !== 'echec' && r.manquants && r.manquants.length && c.email && !c.offerte) {
    const manquants = r.manquants.map((m) => regles.NOMS_MATERIEL[m] || m);
    await prevenirPapote(`Éléments manquants non prélevés : ${c.nom || c.email || id}`, event.data.after,
      ['Une fois le moyen de paiement changé par le client, retoucher « Matériel reçu » sur la commande : seul ce qui reste dû est prélevé.', `La tablette est revenue sans ${manquants.join(', ')}, et le prélèvement de ${mail.euros((r.montant || 0) - (r.retenue || 0))} a été refusé (${r.erreur || 'raison inconnue'}).`])
      .catch((e) => logger.error(`Commande ${id} : Papote non prévenu`, e.message));
    try {
      await envoyerMail(c.email, mail.tabletteRecue({ compte: carteAttendue.compteDe(c), nom: c.nom, rembourse: 0, manquants, montant: r.montant || 0, retenue: r.retenue || 0, echec: true, deces: c.motif === 'deces', dette: await require('./dette').pourMail(ref, c) }));
    } catch (e) {
      logger.error(`Commande ${id} : e-mail « tablette reçue » non parti`, e.message);
    }
  }

  if (r.statut === 'rendue' && rAvant.statut !== 'rendue') await finirRetour(event.data.after);
}

// Tablette revenue : ce qui est à rendre est remboursé, puis le client reçoit « tablette reçue ».
// prevenir : false quand l'e-mail de la casse dit déjà ce qui est rendu (casse.js).
async function finirRetour(snap, { prevenir = true } = {}) {
  const { ref, id } = snap;
  const c = snap.data();
  const r = c.restitution;
  if (casse.attendAnnonce(c)) return;
  const retenue = casse.retenueTotale(c);
  const retractation = c.remboursement && c.remboursement.statut === 'au-retour' ? c.remboursement.montant : null;
  let rembourse = 0;
  if (retractation != null) {
    try {
      rembourse = await rembourser(id, retenue);
      await ref.update({ remboursement: { statut: 'fait', montant: rembourse, le: FieldValue.serverTimestamp() } });
    } catch (e) {
      logger.error(`Commande ${id} : remboursement refusé`, e.message);
      if (gestion.stripeSansReponse(e)) return; // panne de Stripe, pas un refus : repris dans l'heure (reprendreCeQuiEstEnPlan)
      const aRendre = retractation - retenue;
      if (retenue && aRendre <= 0 && !gestion.repriseParLaBanque(e)) return; // rien à rendre à la main : repris plus tard
      await ref.update({ 'remboursement.statut': 'echec', 'remboursement.erreur': e.message, 'remboursement.montant': aRendre });
      await prevenirPapote(`Remboursement à faire à la main : ${c.nom || c.email || id}`, snap,
        gestion.repriseParLaBanque(e) ? DEJA_REPRIS : [`Rembourser ${mail.euros(aRendre)} depuis Stripe.`, `La tablette est revenue, mais Stripe a refusé le remboursement (${e.message}).`]);
      return;
    }
  }
  // Matériel prélevé avant le retour (200 €), rendu à l'instant par tabletteRendue : dit aussi.
  if (r.rembourse && r.rembourse.statut === 'fait') rembourse += r.rembourse.montant || 0;
  // Commande offerte (famille supprimée, matériel repris par Papote) : pas d'e-mail au proche.
  if (!prevenir || !c.email || c.offerte || retenue > (r.retenue || 0)) return;
  try {
    await envoyerMail(c.email, mail.tabletteRecue({
      compte: carteAttendue.compteDe(c), nom: c.nom, rembourse, manquants: (r.manquants || []).map((m) => regles.NOMS_MATERIEL[m] || m), montant: r.montant || 0, retenue: (r.retenue || 0) + ((r.rembourse || {}).garde || 0), perduEnRoute: r.perduEnRoute === true,
      deces: c.motif === 'deces', dette: await require('./dette').pourMail(ref, c),
    }));
  } catch (e) {
    logger.error(`Commande ${id} : e-mail « tablette reçue » non parti`, e.message);
  }
}

// Chaque jour : rappel au client dont la tablette est partie mais pas encore jumelée (J+5, J+12),
// puis signalement à l'administrateur (alerteJumelage) à J+20.
// Tablette entrée dans sa famille préparée, mais toujours aucun proche dans l'appli (M7, Tanguy 12/11) : e-mail à
// celui qui a payé à 2 jours, ligne « À faire » pour Papote à 5 jours (alerteSansProche, effacée dès qu'un proche
// arrive). Regardé pendant 30 jours après l'entrée de la tablette seulement : une lecture par commande et par jour.
const JOUR_MS = 24 * 60 * 60 * 1000;
async function relancerSansProche(snap, c, maintenant) {
  const entree = c.tabletteRelieeLe && c.tabletteRelieeLe.toMillis ? c.tabletteRelieeLe.toMillis() : null;
  if (!c.famillePreparee || !c.fid || !entree) return;
  const depuis = maintenant - entree;
  if (depuis < 2 * JOUR_MS || depuis > 30 * JOUR_MS) return;
  // Relance faite, pas encore 5 jours : rien à relire avant la ligne « À faire ».
  if (c.relanceSansProche && !c.alerteSansProche && depuis < 5 * JOUR_MS) return;
  const proches = await db.collection(`families/${c.fid}/members`).where('role', '==', 'famille').where('status', '==', 'active').limit(1).get();
  if (!proches.empty) {
    if (c.alerteSansProche) await snap.ref.update({ alerteSansProche: FieldValue.delete() });
    return;
  }
  if (!c.relanceSansProche && c.email) {
    const fam = (await db.doc(`families/${c.fid}`).get()).data() || {};
    await envoyerMail(c.email, mail.tabletteSansProche({ nom: fam.nomAChoisir ? null : fam.name, client: c.nom, lien: 'https://app.mapapote.fr/' }));
    await snap.ref.update({ relanceSansProche: true });
  }
  if (depuis >= 5 * JOUR_MS && !c.alerteSansProche) await snap.ref.update({ alerteSansProche: true });
}

// Deux jours après la commande (Tanguy, 07/12 : J+2) : si personne n'a encore envoyé de photo dans l'espace famille
// préparé, un e-mail à celui qui a payé l'invite à en envoyer une, qui attendra sur la tablette. Une seule fois
// (premierePhotoMail), lancé avec les rappels de 10 h : commandes payées depuis 44 h à 5 jours (premierePhotoDue,
// relances-photos.js).
const { premierePhotoDue } = require('./relances-photos');

async function premieresPhotos(maintenant = Date.now()) {
  let n = 0;
  const recentes = await db.collection('commandes').where('creeLe', '>=', new Date(maintenant - 5 * JOUR_MS)).get();
  for (const snap of recentes.docs) {
    const c = snap.data();
    if (!premierePhotoDue(c, maintenant) || regles.finDemandee(c)) continue;
    try {
      const envois = await db.collection(`families/${c.fid}/posts`).limit(1).get();
      if (!envois.empty) { await snap.ref.update({ premierePhotoMail: 'inutile' }); continue; }
      const fam = (await db.doc(`families/${c.fid}`).get()).data() || {};
      await envoyerMail(c.email, mail.premierePhoto({ nom: c.nom, proche: fam.nomAChoisir ? null : fam.name, lien: await lienDirectPayeur(c) }));
      await snap.ref.update({ premierePhotoMail: FieldValue.serverTimestamp() });
      n += 1;
    } catch (e) {
      logger.error(`Commande ${snap.id} : e-mail « première photo » non parti`, e.message);
    }
  }
  return n;
}

// Tablette pas partie après le délai annoncé (« sous 3 à 5 jours ouvrés » ; répétition du lancement, 25/12) : trop de
// commandes d'un coup, réassort en route… Un seul e-mail à celui qui a payé (retardMail), avant qu'il ne s'inquiète.
// Pas après « Colis perdu » ou « Reprendre le colis » : il a déjà eu ses nouvelles.
const RETARD_JOURS = regles.ATTENTE_ENVOI; // 5 jours ouvrés et un week-end
const RETARD_MAX_JOURS = 30; // les commandes d'avant ne reçoivent rien d'un coup
function retardDu(c, maintenant) {
  if (c.expedition !== 'a-preparer' || c.retardMail || !c.email || c.offerte || c.colisPerdu || c.colisRepris) return false;
  // Prélèvement : le délai court du jour où la banque a confirmé.
  const depuis = maintenant - ((c.paiementConfirmeLe || c.creeLe || {}).toMillis ? (c.paiementConfirmeLe || c.creeLe).toMillis() : maintenant);
  return depuis > RETARD_JOURS * JOUR_MS && depuis < RETARD_MAX_JOURS * JOUR_MS;
}

async function envoisEnRetard(maintenant = Date.now()) {
  const aPreparer = await db.collection('commandes').where('expedition', '==', 'a-preparer').get();
  for (const snap of aPreparer.docs) {
    const c = snap.data();
    if (!retardDu(c, maintenant) || regles.finDemandee(c)) continue;
    try {
      await envoyerMail(c.email, mail.envoiEnRetard({ nom: c.nom }));
      await snap.ref.update({ retardMail: FieldValue.serverTimestamp() });
    } catch (e) {
      logger.error(`Commande ${snap.id} : e-mail « part un peu plus tard » non parti`, e.message);
    }
  }
}

// messages faux (tâche « Aider à installer la tablette » coupée) : plus rien au client, Papote reste prévenu.
async function rappelsJumelage({ messages = true } = {}) {
  const maintenant = Date.now();
  let n = 0;
  const envoyees = await db.collection('commandes').where('expedition', '==', 'envoyee').get();
  for (const snap of envoyees.docs) {
    const c = snap.data();
    // Arrêt demandé, tablette à rendre, deuil : plus de « votre tablette vous attend » ni d'« invitez la famille ».
    if (regles.finDemandee(c)) continue;
    // Famille préparée : en attente tant que la tablette n'y est pas entrée (tabletteRelieeLe, famille-preparee.js).
    if (require('./famille-preparee').regles.tabletteDansLaFamille(c)) {
      if (messages) await relancerSansProche(snap, c, maintenant).catch((e) => logger.error(`Commande ${snap.id} : relance « personne dans l'appli »`, e.message));
      continue;
    }
    const depart = c.envoyeeLe && c.envoyeeLe.toMillis();
    // Tablette arrivée il y a 48 h (colis retiré, remise en main propre par Papote, ou colis sans suivi compté arrivé)
    // et toujours pas entrée : sans doute pas de connexion chez la personne (M0). Une seule fois (alerteConnexion).
    const arrivee = livraison.arriveeTablette(c);
    // Déjà 20 jours (tâche manquée, vieille commande) : seule l'alerte des 20 jours ci-dessous part.
    if (!c.alerteConnexion && !c.alerteJumelage && arrivee && livraison.alerteConnexionDue(arrivee.le, maintenant)
      && !livraison.alerteDue(depart, maintenant)) {
      await snap.ref.update({ alerteConnexion: true });
      const a = livraison.alerteConnexion({ ...c, id: snap.id }, arrivee.comment);
      logger.warn(`Commande ${snap.id} : ${a.titre}`);
      await prevenirPapote(a.titre, snap, a.detail);
    }
    if (livraison.alerteDue(depart, maintenant) && !c.alerteJumelage) {
      await snap.ref.update({ alerteJumelage: true });
      logger.warn(`Commande ${snap.id} : tablette toujours pas jumelée 20 jours après l'envoi.`);
      // Tanguy prévenu par e-mail (A3) : le premier prélèvement tombe dans 13 jours, à lui d'appeler le client.
      await prevenirPapote(`Tablette pas installée 20 jours après l'envoi : ${c.nom || c.email || snap.id}`, snap,
        ['Appelez le client avant le premier prélèvement (33 jours après l\'envoi).', 'La tablette est partie il y a 20 jours et n\'est toujours pas reliée à une famille.', 'Colis revenu chez vous ? « Colis revenu » sur la commande l\'annule et rembourse les 60 €.',
          ...(arrivee ? [] : ['Colis jamais retiré et introuvable ? « Colis perdu » sur la commande prépare une autre tablette.'])]);
    }
    const numero = livraison.rappelDu(depart, c.rappels, maintenant);
    if (!numero || !c.email || !messages) continue;
    // Tâche rallumée après une longue coupure : les rappels en retard ne partent pas un jour après l'autre.
    if (c.dernierRappelLe && maintenant - c.dernierRappelLe.toMillis() < 2 * JOUR_MS) continue;
    const colis = livraison.colisAuRappel(c, maintenant);
    if (colis === 'patienter') continue;
    try {
      await envoyerMail(c.email, mail.rappelJumelage({
        nom: c.nom, numero, code: c.code ? regles.afficherCode(c.code) : null, formule: c.formule,
        lien: await lienDirectPayeur(c).catch(() => null), ou: livraison.ouLivree(c), recue: !!arrivee && arrivee.comment !== 'estimee', attend: colis === 'attend',
      }));
      await snap.ref.update({ rappels: numero, dernierRappelLe: FieldValue.serverTimestamp() });
      n += 1;
    } catch (e) {
      logger.error(`Commande ${snap.id} : rappel de jumelage non parti`, e.message);
    }
  }
  return n;
}

const support = require('./support');
exports.supportChat = support.supportChat;
// Assistant de l'admin (page #aide) : répond sur l'état réel lu en direct et sur le guide, n'agit jamais (ia-admin.js).
exports.iaAdmin = require('./ia-admin').iaAdmin;
// Déclaration guidée depuis la bulle d'aide de l'appli (casse, chargeur, vol, colis, panne), photos jointes ; vue admin.
const declaration = require('./declaration');
exports.declarationChat = declaration.declarationChat;
exports.gestionDeclarations = declaration.gestionDeclarations;

// Tablette volée ou perdue : un seul geste coupe son identité (ordre verrouiller/usine, fiches membre, comptes Auth,
// clé App Check, fiche stock « perdue »). Admin seulement. Détail et ordre des étapes : tablette-volee.js.
const tabletteVolee = require('./tablette-volee');
exports.tabletteVolee = onCall({ maxInstances: 1 }, async (request) => {
  droitsAdmin.exigerDroit(request, 'tabletteVolee', HttpsError);
  await verifierFiche(request, 'tabletteVolee');
  const r = await tabletteVolee.revoquer({
    db, auth: admin.auth(), qui: request.auth.uid, maintenant: () => Date.now(),
    supprimerChamp: () => FieldValue.delete(), ajouterHistorique: (x) => FieldValue.arrayUnion(x),
    horodatage: () => FieldValue.serverTimestamp(), preparerReveil: (fid) => require('./reveil').preparerReveil(db, fid),
  }, request.data || {});
  if (!r.ok) throw new HttpsError('failed-precondition', r.erreur);
  // Sa carte SIM est partie avec elle.
  const fiche = (await db.collection('stock').where('serieAndroid', '==', request.data.serie.trim()).limit(1).get()).docs[0];
  if (fiche) await gestion.perdreSim(fiche.id, request.auth.token.email || request.auth.uid).catch((e) => logger.error(`Tablette ${request.data.serie} : carte SIM pas suspendue`, e.message));
  logger.warn(`Tablette ${request.data.serie} révoquée par ${request.auth.uid} : ${JSON.stringify(r)}`);
  return r;
});
// « Je m'en occupe » d'un proche pendant un SOS (app famille) : families/{fid}.sosPris, le premier gagne. Aucune
// notification ni e-mail d'ici : la tablette, réveillée par le changement de sa famille, prévient les autres par SMS.
const sosPris = require('./sos-pris');
exports.sosJeMenOccupe = onCall({ region: 'europe-west1', maxInstances: 5 }, async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Connexion requise.');
  const r = await sosPris.prendre({
    db, horodatage: () => FieldValue.serverTimestamp(), maintenant: () => Date.now(),
  }, request.auth.uid, request.data || {});
  if (r.erreur) throw new HttpsError(r.code, r.erreur);
  logger.info(`SOS ${request.data.fid} : « Je m'en occupe » de ${request.auth.uid} → ${r.ok ? 'pris' : r.raison}`);
  return r;
});
// Compte de démonstration des examinateurs d'Apple et de Google Play (compte-demo.js) : ouvert et fermé depuis l'admin ;
// l'appli demande la tablette inventée de cette seule famille.
const compteDemo = require('./compte-demo');
exports.gestionDemo = onCall({ maxInstances: 1, timeoutSeconds: 120 }, async (request) => {
  droitsAdmin.exigerDroit(request, 'gestionDemo', HttpsError);
  await verifierFiche(request, 'gestionDemo');
  return compteDemo.gestion({
    db, auth: admin.auth(), HttpsError, logger, effacerFamille: (d) => require('./gestion').effacerFamille(d),
  }, request);
});
exports.tabletteDemo = onCall({ maxInstances: 2, timeoutSeconds: 60 }, compteDemo.brancherTablette({
  db, auth: () => admin.auth(), HttpsError, logger, effacerFamille: (d) => require('./gestion').effacerFamille(d),
}));
// Vraies photos de la famille dans l'invitation, pour la personne invitée et connectée seulement (photos-invitation.js).
exports.photosInvitation = onCall({ region: 'europe-west1', maxInstances: 5 }, (request) => require('./photos-invitation')
  .photosInvitation({ db }, request.auth && request.auth.token, request.data || {}));
// « Tester la sonnerie » (Réglages de l'app famille, Tanguy 11/12) : notification d'essai vers le seul téléphone qui la
// demande, pour savoir s'il sonne vraiment (sonnerie-essai.js).
const sonnerieEssai = require('./sonnerie-essai');
exports.essaiSonnerie = onCall({ maxInstances: 2 }, async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Connexion requise.');
  const r = await sonnerieEssai.essayer({
    db, maintenant: () => Date.now(), pousser: push.pousser, messagerie: () => admin.messaging(),
  }, request.auth.uid, request.data || {});
  if (r.erreur) throw new HttpsError(r.code, r.erreur);
  logger.info(`Essai de sonnerie de ${request.auth.uid} (${request.data.fid}) : ${r.ok ? 'envoyé' : r.raison}`);
  return r;
});
// L'ordre de révocation est exécuté (ou refusé) par la tablette : son compte est désactivé.
exports.tabletteVoleeSuite = onDocumentUpdated(
  { document: 'families/{fid}/commands/{cid}', database: BASE_FIRESTORE, region: REGION_FIRESTORE },
  async (event) => {
    const uid = tabletteVolee.apresOrdre(event.data.before.data(), event.data.after.data());
    if (!uid) return;
    await admin.auth().updateUser(uid, { disabled: true }).catch((e) => logger.error(`Révocation ${uid} : ${e.message}`));
    await tabletteVolee.retirerCles(db, event.data.after.get('serie'));
    await tabletteVolee.noterSuite(db, event.data.after.ref.path, event.data.after.data(), Date.now());
  });

// Stock de tablettes, commandes, factures et comptabilité (page web/gestion.html, admin).
// Personnes de l'admin et leurs droits (21/12) : la liste, l'ajout, le retrait ; badges posés à la 1re connexion.
exports.adminPersonnes = onCall(droitsAdmin.brancherPersonnes({ db: () => db, auth: () => admin.auth(), HttpsError }));
exports.adminActiver = onCall({ maxInstances: 2 }, droitsAdmin.brancherActiver({ db: () => db, auth: () => admin.auth(), HttpsError }));
const gestion = require('./gestion');
// Le jumelage d'une tablette du stock relie sa commande à la famille (gestion.gestionJumelage).
gestion.brancher({ appliquer, payeNonRendu,
  finirRemboursement: async (id, options) => finirRetour(await db.doc(`commandes/${id}`).get(), { prevenir: false, ...options }) });
exports.gestionDonnees = gestion.gestionDonnees;
exports.gestionStock = gestion.gestionStock;
exports.gestionDepense = gestion.gestionDepense;
exports.gestionStripe = gestion.gestionStripe;
exports.gestionCommande = gestion.gestionCommande;
exports.gestionEchangesMail = gestion.gestionEchangesMail;
exports.gestionNotifAdmin = gestion.gestionNotifAdmin;
exports.gestionBanque = gestion.gestionBanque;
exports.gestionPiece = gestion.gestionPiece;
exports.gestionLireFacture = gestion.gestionLireFacture;
exports.gestionAutomatiser = gestion.gestionAutomatiser;
// Page Réglages > Automatique (interrupteurs.js) : { action: 'couper' | 'rallumer' | 'apercu' | 'lancer', id }.
exports.gestionTache = onCall({
  secrets: [STRIPE_SECRET, SENDCLOUD_API, MAIL_MOT_DE_PASSE, ...['ANTHROPIC_API_KEY', 'FACTURES_MOT_DE_PASSE'].map((n) => defineSecret(n))],
  timeoutSeconds: 540, memory: '512MiB', maxInstances: 2,
}, async (request) => {
  droitsAdmin.exigerDroit(request, 'gestionTache', HttpsError);
  await verifierFiche(request, 'gestionTache');
  const { action, id } = request.data || {};
  const qui = request.auth.token.email || request.auth.uid;
  if (action === 'lancer' && id === 'colis') { await gestion.automatiser(qui); return { ok: true }; }
  if (!interrupteurs.existe(id)) throw new HttpsError('invalid-argument', 'Tâche inconnue.');
  if (action === 'couper') { await interrupteurs.couper(db, id, qui); return { ok: true }; }
  if (action === 'rallumer') { await interrupteurs.rallumer(db, id); return { ok: true }; }
  if (action === 'apercu') return apercuRallumage(id);
  if (action !== 'lancer' || !interrupteurs.TACHES[id].lancer) throw new HttpsError('invalid-argument', 'Action inconnue.');
  const faire = {
    courrier: () => gestion.gestionCourrier(), livres: () => gestion.gestionCloture(), recap: () => gestion.gestionRecap(),
    depenses: () => gestion.lancerPartie('depenses'), factures: () => gestion.lancerPartie('factures'),
  };
  let r;
  try { r = await faire[id](); } catch (e) {
    logger.warn(`Tâche ${id} lancée à la main`, e.message);
    throw new HttpsError('failed-precondition', `Ça n'a pas marché : ${e.message}`);
  }
  if (!r) throw new HttpsError('failed-precondition', 'Cette tâche est coupée : rallumez-la d\'abord.');
  if (r.erreur) throw new HttpsError('failed-precondition', `Ça n'a pas marché : ${r.erreur}`);
  return { ok: true, n: r.n || 0 };
});

// Avant de rallumer « Prélever le matériel » ou « Arrêter les impayés » : ce qui partira au prochain passage.
async function apercuRallumage(id) {
  // Prochain passage de restitutions (9 h) : une échéance d'ici là compte aussi.
  const maintenant = Date.now();
  const { heure } = require('./taches')._test.heureParis(maintenant);
  const passage = maintenant + ((heure < 9 ? 9 : 33) - heure) * 3600e3;
  const lignes = [];
  if (id === 'materiel') {
    const [retours, casses] = await Promise.all([
      db.collection('commandes').where('restitution.statut', '==', 'attendue').get(),
      db.collection('commandes').where('casse.statut', '==', 'annoncee').get(),
    ]);
    for (const d of retours.docs) {
      const c = d.data();
      const r = c.restitution;
      if ((r.mailAuRetrait && !r.mailLe) || r.enRouteLe || c.motif === 'deces' || !regles.restitutionEchue(r, passage)
        || !regles.materielParti(c) || regles.materielOffert(c)) continue;
      lignes.push({ nom: c.nom || c.email || d.id, montant: regles.penaliteRestitution(c) });
    }
    for (const d of casses.docs) {
      const c = d.data();
      if (require('./casse').aPrelever(c.casse, passage, c)) lignes.push({ nom: c.nom || c.email || d.id, montant: c.casse.montant || 0 });
    }
  }
  if (id === 'impayes') {
    const familles = await db.collection('families').where('abonnement.statut', 'in', ['impaye', 'suspendu']).get();
    for (const d of familles.docs) {
      const a = d.get('abonnement');
      const quoi = regles.graceDepassee(a, passage) ? 'en pause' : regles.arretAutomatiqueDu(a, passage) ? 'arrêté' : null;
      if (quoi) lignes.push({ nom: d.get('name') || d.id, quoi });
    }
  }
  return { ok: true, lignes, demain: heure >= 9 };
}
exports.gestionReglages = gestion.gestionReglages;
exports.gestionBudget = gestion.gestionBudget;
exports.gestionRecapMaintenant = gestion.gestionRecapMaintenant;
exports.gestionCourrierMaintenant = gestion.gestionCourrierMaintenant;
exports.gestionCloturer = gestion.gestionCloturer;
exports.gestionSim = gestion.gestionSim;
exports.gestionAccessoire = gestion.gestionAccessoire;
exports.gestionService = gestion.gestionService;
exports.gestionEtiquette = gestion.gestionEtiquette;
exports.gestionAnnulerEtiquette = gestion.gestionAnnulerEtiquette;
exports.gestionClients = gestion.gestionClients;
exports.gestionConsentement = gestion.gestionConsentement;
exports.gestionCampagne = gestion.gestionCampagne;
exports.desinscription = gestion.desinscription;
exports.gestionSupprimerFamille = gestion.gestionSupprimerFamille;
exports.gestionFamilleOfferte = gestion.gestionFamilleOfferte;
exports.gestionCodeRemplacement = gestion.gestionCodeRemplacement;
exports.gestionChangerPayeur = gestion.gestionChangerPayeur;
exports.gestionCartePayeur = gestion.gestionCartePayeur;
exports.gestionCommandeOfferte = gestion.gestionCommandeOfferte;
exports.gestionAnnulerCommande = gestion.gestionAnnulerCommande;
exports.gestionReprendreColis = gestion.gestionReprendreColis;
exports.gestionParcours = gestion.gestionParcours;
exports.gestionRenvoyerCode = gestion.gestionRenvoyerCode;
exports.gestionJumelage = gestion.gestionJumelage;
exports.gestionCourrielTraite = gestion.gestionCourrielTraite;
exports.gestionHistorique = gestion.gestionHistorique;
exports.gestionMailErreurRegle = gestion.gestionMailErreurRegle;
exports.gestionCasse = gestion.gestionCasse;
exports.gestionReclamation = gestion.gestionReclamation;
exports.contesterCasse = gestion.contesterCasse;

// Installation d'une nouvelle tablette depuis le téléphone du premier proche (installation.js).
const installation = require('./installation').brancher({
  db, compteVerifie, envoyerMail, mail, appli: APPLI_FAMILLE, logger, stockage: () => admin.storage().bucket(base.BUCKET_STORAGE),
  // B3 : une seule commande en attente à l'e-mail d'un membre → reliée ; sinon Tanguy est prévenu.
  relierParEmail: async (fid, emails) => {
    const lots = [];
    for (let i = 0; i < emails.length; i += 10) lots.push(emails.slice(i, i + 10));
    const trouvees = new Map();
    for (const lot of lots) {
      const r = await db.collection('commandes').where('email', 'in', lot).where('fid', '==', null).get();
      r.docs.filter((d) => d.get('expedition') !== 'annulee').forEach((d) => trouvees.set(d.id, d));
    }
    if (trouvees.size !== 1) return trouvees.size;
    await appliquer(fid, [...trouvees.keys()][0]);
    return 1;
  },
  prevenirPapote: (titre, detail) => prevenirPapote(titre, null, detail),
  notifier: (fid, uids, data) => push.envoyer(db, fid, uids, data, 24 * 3600),
});
exports.reserverTablette = onCall({ maxInstances: 2 }, installation.reserverTablette);
exports.nommerFamille = onCall({ secrets: [MAIL_MOT_DE_PASSE], maxInstances: 2 }, installation.nommerFamille);
exports.finirInstallation = onCall({ secrets: [MAIL_MOT_DE_PASSE], maxInstances: 2 }, installation.finirInstallation);
// Installation d'une tablette par QR code (provisionnement Android), sans PC (installation-qr.js).
const installationQr = require('./installation-qr').brancher({ db: base.db, logger, verifierAdmin: (request) => gestion.verifierAdmin(request, 'installationQr') });
exports.jetonInstallation = onCall({ maxInstances: 2 }, async (request) => { await verifierFiche(request, 'installationQr'); return installationQr.jetonInstallation(request); });
// Sans compte ni App Check : la tablette vient d'être remise à zéro ; le jeton (32 caractères, 24 h) est la preuve.
exports.inscrireTablette = onCall({ maxInstances: 2 }, installationQr.inscrireTablette);
// PC d'installation reliés depuis l'admin, sans la clé d'administration (postes.js, 28/12). posteTablette : sans compte ni App
// Check, la clé du PC (256 bits au hasard) est la preuve.
const estResponsable = async (uid) => { const u = await admin.auth().getUser(uid).catch(() => null); return !!u && !u.disabled && droitsAdmin.estResponsable(u.customClaims || {}); };
const postes = require('./postes').brancher({
  db: base.db, auth: () => admin.auth(), logger, verifierAdmin: (request, fonction) => gestion.verifierAdmin(request, fonction),
  prevenir: (message) => require('./push-admin').envoyer(db, message, { messagerie: () => admin.messaging(), pour: estResponsable, logger }),
});
exports.gestionPoste = onCall({ maxInstances: 2 }, async (request) => {
  verifierAdmin(request, 'gestionPoste');
  await verifierFiche(request, 'gestionPoste');
  return postes.gestionPoste(request);
});
exports.posteTablette = onCall({ maxInstances: 2 }, postes.posteTablette);
exports.annulerInstallation = onCall({ timeoutSeconds: 300, memory: '512MiB', maxInstances: 2 }, installation.annulerInstallation);

const jumelagePush = require('./jumelage-push');

// Famille préparée dès la commande (famille-preparee.js) : la tablette affiche son code, le serveur la fait
// entrer dans la famille de sa commande sans que personne ne scanne. gestionJumelage met ensuite sa fiche à jour.
exports.jumelageAutomatique = onDocumentCreated(
  { document: 'pairings/{code}', database: BASE_FIRESTORE, region: REGION_FIRESTORE, secrets: [MAIL_MOT_DE_PASSE] },
  async (event) => {
    await famillePreparee.jumeler(event.data.ref, event.data.data());
    // Nouveau code d'une tablette à qui un ordre « carte SIM » n'a pas encore été exécuté : l'ordre y est recopié.
    await gestion.simTablette().reporter(event.data.ref, event.data.data())
      .catch((e) => logger.error(`Carte SIM : ordre non reporté sur ${event.params.code}`, e.message));
    // Réveil de la tablette (jumelage-push.js) : elle relit son code tout de suite, et sait que les réveils arrivent.
    await jumelagePush.prevenir(event.params.code, event.data.data(), { logger });
  });

// Fiche du stock reliée à une commande (admin, remplaçante, famille d'essai) : la tablette allumée entre dans sa famille
// tout de suite, sans attendre d'écrire son code suivant (Tanguy, 29/12).
exports.stockRelie = onDocumentUpdated(
  { document: 'stock/{id}', database: BASE_FIRESTORE, region: REGION_FIRESTORE, secrets: [MAIL_MOT_DE_PASSE], maxInstances: 3 },
  async (event) => {
    const apres = event.data.after.data();
    if (reglesFamille.ficheRelie(event.data.before.data(), apres)) await relierTablette(apres.commande, event.params.id, event);
  });

// Âge du code compté à l'heure du serveur, celle de l'écriture qui a déclenché (comme tabletteAuDepart).
async function relierTablette(commandeId, stock, event) {
  const ecrite = event.data.after.updateTime;
  try {
    await famillePreparee.tabletteARelier(commandeId, { stock, maintenant: ecrite && ecrite.toMillis ? ecrite.toMillis() : Date.now() });
  } catch (e) {
    logger.error(`Commande ${commandeId} : tablette non reliée tout de suite (elle le sera à son prochain code)`, e.message);
  }
}

// Modification du code d'une tablette : réveil de la tablette si ça la concerne (jumelage-push.js), puis
// résultat du test de la carte SIM écrit par la tablette dans son code (pairings/{code}.simTest) : recopié sur sa
// fiche du stock (stock/{id}.simTest, avec le verdict), que l'admin relit (sim-installation.js).
exports.simInstallation = onDocumentUpdated(
  { document: 'pairings/{code}', database: BASE_FIRESTORE, region: REGION_FIRESTORE },
  async (event) => {
    const apres = event.data.after.data();
    // Famille prête ou nouvel ordre de l'admin : la tablette est prévenue, elle ne relit plus son code en boucle.
    if (apres && jumelagePush.doitPrevenir(event.data.before.data(), apres)) {
      await jumelagePush.prevenir(event.params.code, apres, { logger });
    }
    if (!apres || !apres.simTest) return;
    await gestion.simTablette().copier(event.params.code, event.data.before.data(), apres);
  });

// « Comment appelez-vous la personne ? » dans l'appli, la première fois qu'un responsable ouvre une famille préparée.
exports.nommerFamillePreparee = onCall({ maxInstances: 2 }, async (request) => {
  const { uid } = compteVerifie(request);
  const { fid, nom } = request.data || {};
  if (typeof fid !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(fid)) throw new HttpsError('invalid-argument', 'Famille manquante.');
  if (!(await membreActif(fid, uid))) throw new HttpsError('permission-denied', 'Réservé aux membres de la famille.');
  return famillePreparee.nommer(fid, uid, nom);
});

// « N téléphones reçoivent les appels » dans l'appli (D1, Tanguy 2026-10-27) : les jetons sont privés
// (members/{uid}/private/push), l'appli ne peut pas les lire pour les autres ; le serveur pose
// members/{uid}.recoitAppels (vrai si au moins un jeton, navigateur ou app Android) à chaque écriture.
exports.telephoneAppels = onDocumentWritten(
  { document: 'families/{fid}/members/{uid}/private/push', database: BASE_FIRESTORE, region: REGION_FIRESTORE },
  async (event) => {
    const apres = event.data && event.data.after;
    const recoit = Boolean(apres && apres.exists && ((apres.get('tokens') || []).length || (apres.get('natifs') || []).length || (apres.get('ios') || []).length));
    const membre = db.doc(`families/${event.params.fid}/members/${event.params.uid}`);
    try {
      const snap = await membre.get();
      if (!snap.exists || Boolean(snap.get('recoitAppels')) === recoit) return;
      await membre.update({ recoitAppels: recoit });
    } catch (e) {
      if (e.code !== 5) throw e;
    }
  });

// Un téléphone ne sonne que pour le dernier compte connecté dessus (jeton-unique.js) : chaque jeton ajouté
// à une fiche est retiré des fiches des autres comptes, toutes familles.
exports.jetonUnique = onDocumentWritten(
  { document: 'families/{fid}/members/{uid}/private/push', database: BASE_FIRESTORE, region: REGION_FIRESTORE },
  async (event) => {
    const lire = (s) => (s && s.exists ? s.data() : null);
    const n = await require('./jeton-unique').retirerAilleurs(db, {
      uid: event.params.uid,
      avant: lire(event.data && event.data.before),
      apres: lire(event.data && event.data.after),
    });
    if (n) logger.info('Jeton de téléphone retiré d\'autres comptes', { fid: event.params.fid, uid: event.params.uid, n });
  });

const { uidDesTablettes } = require('./uid-tablette');
// Nombre de proches d'une famille (membres « famille » qui ont rejoint), lu par les règles
// Firestore pour refuser un 31e proche. Recalculé seulement quand un proche arrive, part ou est accepté :
// pas aux battements de la tablette (2 à 3 écritures toutes les 10 min), qui relisaient toute la famille.
const estProche = (snap) => Boolean(snap && snap.exists && snap.get('role') === 'famille' && snap.get('status') !== 'pending');
// Le même déclencheur suit aussi la carte SIM des tablettes (sim-hors-service.js : sans réseau depuis 2 h, Tanguy seul
// prévenu ; aucune lecture pour un rapport normal) : pas de tâche planifiée en plus, d'où le secret des e-mails.
exports.compterProches = onDocumentWritten(
  { document: 'families/{fid}/members/{uid}', database: BASE_FIRESTORE, region: REGION_FIRESTORE, secrets: [MAIL_MOT_DE_PASSE] },
  async (event) => {
    // Fiche d'une tablette : son uid y est écrit, pour le relais des appels (règles 2, R3 ; uid-tablette.js).
    const apres = event.data && event.data.after && event.data.after.exists ? event.data.after.data() : null;
    await uidDesTablettes(db, event.params.fid, event.params.uid, apres)
      .catch((e) => logger.warn(`Famille ${event.params.fid} : uid des tablettes non écrit`, e.message));
    const avant = event.data && event.data.before && event.data.before.exists ? event.data.before.data() : null;
    // Fiche d'une tablette supprimée, par n'importe quel chemin : les codes par lesquels son compte pourrait rentrer
    // seul dans la famille sont fermés (tablette-volee.js, fermerCodes ; audit du 19/11).
    if (tabletteVolee.tabletteSortie(avant, apres)) {
      await tabletteVolee.fermerCodes(db, event.params.uid, Date.now(), { sortie: true })
        .then((n) => { if (n) logger.info(`Famille ${event.params.fid} : ${n} code(s) fermé(s) après la sortie de la tablette ${event.params.uid}`); })
        .catch((e) => logger.error(`Famille ${event.params.fid} : codes de la tablette ${event.params.uid} non fermés`, e.message));
      // Les petits documents rangés sous sa fiche (jeton de réveil, relevés de la carte SIM) ne partent pas avec elle.
      await tabletteVolee.effacerSousFiche(db, event.params.fid, event.params.uid)
        .catch((e) => logger.warn(`Famille ${event.params.fid} : relevés de la tablette ${event.params.uid} non effacés`, e.message));
    }
    await simHorsService.surEcriture({
      db, fid: event.params.fid, uid: event.params.uid, avant, apres, logger,
      prevenir: (contenu) => envoyerMail(EMAIL_PAPOTE, contenu).catch((e) => logger.error(`Alerte SIM non envoyée : ${contenu.subject}`, e.message)),
    }).catch((e) => logger.error(`Famille ${event.params.fid}, tablette ${event.params.uid} : suivi de la carte SIM`, e.message));
    // Fiche d'un proche supprimée (demande refusée, proche retiré ou parti) : la marque « responsables déjà prévenus de
    // sa demande » part avec elle (prevenirDemande). Sinon, s'il redemandait à entrer avec le code famille, plus
    // personne n'était prévenu : ni notification ni e-mail, sa demande attendait qu'un responsable ouvre l'appli.
    if (avant && avant.role === 'famille' && !apres) {
      await db.doc(`limites/demande-${event.params.fid}-${event.params.uid}`).delete()
        .catch((e) => logger.warn(`Famille ${event.params.fid} : marque de demande de ${event.params.uid} non effacée`, e.message));
    }
    const famille = db.doc(`families/${event.params.fid}`);
    // Un proche est parti (fiche supprimée, par lui-même ou par un responsable) : il sort aussi de la liste des
    // responsables. Lui-même n'a pas le droit de l'écrire en partant : il y restait, et gardait les alertes et les
    // e-mails de la famille (responsables.js filtre aussi à l'envoi). Absent de la liste : rien ne change.
    const parti = avant && avant.role === 'famille' && !apres ? { admins: FieldValue.arrayRemove(event.params.uid) } : null;
    if (estProche(event.data && event.data.before) === estProche(event.data && event.data.after)) {
      // Demande refusée ou retirée : le nombre de proches ne change pas, la liste des responsables si.
      if (parti) await famille.update(parti).catch((e) => { if (e.code !== 5) throw e; });
      return;
    }
    const membres = await famille.collection('members').where('role', '==', 'famille').get();
    const nbProches = membres.docs.filter((d) => d.get('status') !== 'pending').length;
    try {
      await famille.update({ nbProches, ...parti });
    } catch (e) {
      // Famille supprimée : rien à compter.
      if (e.code !== 5) throw e;
    }
  });

// Appels de la tablette vers la famille : sonnerie et appel manqué par notification push.
Object.assign(exports, require('./appels'));
// Réveil des tablettes par notification push (plus d'écoute ouverte en permanence) : voir reveil.js.
Object.assign(exports, (({ reveilAppel, reveilOrdre, reveilFamille, reveilMembres, reveilVersion, reveilPing }) => ({ reveilAppel, reveilOrdre, reveilFamille, reveilMembres, reveilVersion, reveilPing }))(require('./reveil')));
// Journal de la tablette envoyé par morceaux (lignes nouvelles seulement) : voir journal-tablette.js.
exports.journalTablette = require('./journal-tablette').journalTablette;

// Protections contre une facture qui s'emballe : coupe-circuit des dépenses Google (budget.js) et plafonds de stockage.
exports.coupeCircuit = require('./budget').coupeCircuit;
// Jeton App Check des tablettes (clé posée à l'installation).
exports.jetonAppCheck = require('./appcheck').jetonAppCheck;
Object.assign(exports, (({ quotaFichier, quotaFichierEfface, quotaEnvois }) => ({ quotaFichier, quotaFichierEfface, quotaEnvois }))(require('./quota')));
Object.assign(exports, (({ compteurPhotosAjout, compteurPhotosRetrait }) => ({ compteurPhotosAjout, compteurPhotosRetrait }))(require('./compteur-photos')));
// Badge « stockage » sur le compte (les règles de Storage ne lisent pas la base « europe ») : badge-stockage.js.
Object.assign(exports, (({ badgeMembre, badgeFamille, badgeStockage }) => ({ badgeMembre, badgeFamille, badgeStockage }))(require('./badge-stockage')));
// Fichiers d'un envoi supprimé effacés par le serveur : menage-fichiers.js.
exports.menageEnvoiSupprime = require('./menage-fichiers').menageEnvoiSupprime;

// Alertes sur le téléphone des responsables : tablette débranchée ou qui ne répond plus.
exports.alertesTablettes = require('./alertes').alertesTablettes;

// E-mails perdus signalés par Brevo (rejet définitif, boîte pleine, bloqué, indésirable…) : noté sur la commande et
// en « À faire ». Protégé par la clé BREVO_WEBHOOK_SECRET (?cle=… ou en-tête) : courriels-perdus.js.
exports.brevoWebhook = onRequest({ secrets: [BREVO_WEBHOOK_SECRET], maxInstances: 2 },
  courrielsPerdus.webhookBrevo(db, () => BREVO_WEBHOOK_SECRET.value(), logger));

// Les autres tâches planifiées, regroupées dans une seule fonction lancée toutes les heures (taches.js : Cloud
// Scheduler est gratuit jusqu'à 3 tâches). Chacune garde son heure : voir taches.PLANNING.
const { toutesReussies } = require('./taches');
exports.tachesHoraires = require('./taches').planifier({
  relancesPaniers: () => siAllumee('paniers', relancesPaniers),
  relancesSepa: () => siAllumee('sepa', relancesSepa),
  restitutions,
  prevenirListeAttente: () => attente.passage(),
  finDeGrace: async () => {
    const [grace, reprise] = await Promise.allSettled([finDeGrace(), reprendreCeQuiEstEnPlan()]);
    for (const r of [grace, reprise]) if (r.status === 'rejected') throw r.reason;
  },
  // Chaque jour à 10 h : rappels de jumelage, e-mails « première photo » (07/12), et dans le même créneau le ménage quotidien (menage.js : journaux de
  // plus de 90 jours, comptes sans famille depuis 3 mois). Pas de nouvelle tâche planifiée (règle de coûts) ; une
  // erreur du ménage est journalisée sans toucher aux rappels.
  rappelsJumelage: async () => {
    // + l'e-mail « Papote, un mois après : votre avis ? » (avis-un-mois.js, Tanguy 16/12), une fois par famille.
    // + l'avis « vos photos seront effacées le … » (purge.js) : en journée, plus à 4 h du matin avec la purge.
    // Une partie en erreur n'empêche pas les autres, mais la tâche est dite ratée (31/12 ; avant, seulement les rappels) :
    // relancée à l'heure suivante (chaque partie note ce qu'elle a envoyé), et la surveillance prévient si ça dure.
    // Les e-mails aux clients se coupent (« Aider à installer la tablette ») ; le ménage, les alertes à Papote,
    // l'avis d'effacement et « part un peu plus tard », jamais.
    const demarrage = async () => {
      const fait = await siAllumee('demarrage', async () => {
        const [rappels, photos, avis] = await Promise.allSettled([rappelsJumelage(), premieresPhotos(), require('./avis-un-mois').avisUnMois()]);
        toutesReussies({ rappels, 'première photo': photos, 'un mois après': avis });
        return { n: rappels.value + (photos.value || 0) + (avis.value || 0) };
      });
      if (!fait) await rappelsJumelage({ messages: false });
    };
    const [aide, menage, effacements, retards] = await Promise.allSettled([demarrage(), require('./menage').menageQuotidien(), require('./purge').avisAvantEffacement(), envoisEnRetard()]);
    toutesReussies({ 'aide au démarrage': aide, menage, 'vos photos seront effacées': effacements, 'part un peu plus tard': retards });
  },
  suivreChezPapote: () => gestion.suivreChezPapote(),
  gestionCourrier: gestion.gestionCourrier, gestionAutomatique: gestion.gestionAutomatique,
  gestionRecap: gestion.gestionRecap, gestionCloture: gestion.gestionCloture,
  // + les attestations fiscales annuelles (NOVA, attestations.js) : rien sans numéro, du 10 janvier au 31 mars sinon.
  gestionCopieVentes: async () => {
    const [copie, attestations] = await Promise.allSettled([gestion.gestionCopieVentes(), siAllumee('attestations', async () => {
      const r = await require('./attestations').attestationsDuJour({
        db, stripe: stripe(), bucket: admin.storage().bucket(process.env.BUCKET_STORAGE || 'papote-famille-eu'), envoyerMail, mail,
        numero: require('./nova').NUMERO, logger,
      });
      return { ...r, n: r.envoyees || 0, erreur: (r.erreurs || [])[0] || null };
    })]);
    if (attestations.value && (attestations.value.sansAdresse || []).length) {
      await prevenirPapote(`Attestations ${attestations.value.annee} : ${attestations.value.sansAdresse.length} client(s) sans adresse postale`, null,
        ['Complétez le nom et l\'adresse du client dans Stripe : l\'attestation part le lendemain matin.', attestations.value.sansAdresse.join(', ')]).catch(() => null);
    }
    toutesReussies({ 'copie des factures': copie, attestations });
    // Avant le 31 mars, c'est la loi : une attestation qui ne part pas se voit dès le 2e essai (surveillance).
    const ratees = ((attestations.value || {}).erreurs || []).length;
    if (ratees) throw new Error(`${ratees} attestation(s) fiscale(s) non envoyée(s)`);
  },
  // « Pas vue depuis N jours » (5 par défaut), chaque matin à 10 h, et « 3 envois pas vus » chaque heure (alertes.js).
  alerteMatin: require('./alertes').alerteMatin,
  alerteNonVus: require('./alertes').alerteNonVus,
  // « Une photo pour Mamie ? » au proche qui n'a rien envoyé depuis 7 jours (relances-photos.js, Tanguy 20/11).
  // creneau : chaque famille seulement à son heure du jour (relances-photos.js, aSonHeure).
  relancesPhotos: () => siAllumee('photos', async () => ({ n: await require('./relances-photos').relancesPhotos({ creneau: true }) })),
  anniversaires: () => siAllumee('anniversaires', async () => ({ n: await require('./anniversaires').anniversaires() })),
  // « Mamie a vu vos 5 photos » vus pendant la nuit, et les réactions de la nuit : annoncés à 8 h (vu-mamie.js, 19/12).
  vusDuMatin: () => require('./vu-mamie').vusDuMatin(),
  // Forfait internet de la tablette : la famille à 95 %, Papote seulement si internet est sans doute coupé (forfait-alerte.js).
  alerteForfait: () => siAllumee('forfait', async () => ({ n: await require('./forfait-alerte').alerteForfait(envoyerMail, { emailPapote: EMAIL_PAPOTE, auth: admin.auth(), estActif: require('./abonnement').estActif }) })),
  // E-mails importants non partis : un seul nouvel essai, puis « À faire » (courriels-perdus.js).
  // + les e-mails d'un message à toutes les familles pas encore partis (annonces.js, 30/12).
  courrielsAReessayer: async () => {
    // + une panne annoncée reste affichée, et « C'est réparé ? » chaque matin tant qu'elle l'est (31/12).
    const [familles, panne, perdus] = await Promise.allSettled([annonces.passage(), annonces.suivre((l) => mail.envoyer({
      smtp: MAIL_SMTP.value(), expediteur: MAIL_EXPEDITEUR.value(), motDePasse: MAIL_MOT_DE_PASSE.value(), a: EMAIL_PAPOTE, sansReprise: true, contenu: mail.rappelPanne(l),
    })), courrielsPerdus.reessayer(db, (a, contenu) => mail.expedier({
      smtp: MAIL_SMTP.value(), expediteur: MAIL_EXPEDITEUR.value(), motDePasse: MAIL_MOT_DE_PASSE.value(), a, contenu,
    }), logger)]);
    if (familles.status === 'rejected') logger.error('Message aux familles : e-mails pas repris', familles.reason);
    if (panne.status === 'rejected') logger.error('Message aux familles : panne pas suivie', panne.reason);
    if (perdus.status === 'rejected') throw perdus.reason;
  },
  // Sauvegarde du dimanche (PC de Tanguy) sans réussite depuis plus de 8 jours : un e-mail, une fois (sauvegarde-alerte.js).
  alerteSauvegarde: () => require('./sauvegarde-alerte').alerteSauvegarde({ db, prevenir: (titre, detail) => prevenirPapote(titre, null, detail) }),
  // Purge mensuelle des données de plus de 12 mois (chat, paniers, familles résiliées) : purge.js.
  purgeMensuelle: require('./purge').purgeMensuelle,
  // Ce qui casse, vu chaque heure : un e-mail à Papote par nouveauté (tablette muette 24 h, alerte reçue par aucun
  // téléphone, impayé, e-mails bloqués, surveillance arrêtée), et l'e-mail de secours des familles dont l'alerte
  // « ne répond plus » ou « débranchée » n'a atteint aucun téléphone (surveillance.js).
  // Juste avant : le relevé des mises à jour des tablettes (maj-tablettes.js), que le bilan lit. S'il échoue, le
  // bilan part quand même (et dit « relevé arrêté », e-mail au bout de 3 heures).
  bilanSurveillance: async () => {
    let releveMaj = null;
    try { releveMaj = await require('./maj-tablettes').releverMaj({ db }); } catch (e) {
      logger.error('Relevé des mises à jour des tablettes', e.message);
      await require('./maj-tablettes').noterEchec({ db, erreur: e.message }).catch(() => {});
    }
    // Crédits payés d'avance, SMS et Claude (credits.js) : un message avant la fin, un quand c'est rechargé.
    const credits = await require('./credits').verifier(db, {
      lireSms: process.env.FIRESTORE_EMULATOR_HOST ? null : () => require('./code-telephone').soldeOvh(OVH_SMS.value()),
      prevenir: (titre, detail) => envoyerMail(EMAIL_PAPOTE, mail.alerteAdmin({ titre, detail })),
    }).catch((e) => { logger.error('Crédits SMS et Claude', e.message); return null; });
    return require('./surveillance').bilanSurveillance({
      db, logger, releveMaj, credits: credits && credits.etat,
      // Lève une erreur si l'e-mail ne part pas : le bilan suivant réessaie (prevenirPapote, lui, avale l'erreur).
      prevenir: (titre, detail) => envoyerMail(EMAIL_PAPOTE, mail.alerteAdmin({ titre, detail })),
      responsables: (fid, famille) => responsablesActifs(db, fid, famille, { logger }),
      secourir: (fid, uids, message) => require('./sonnerie-perdue').ecrire(db, fid, uids, (f) => mail.alerteProche({ ...message, prenom: f && f.get('name') })),
      messageTablette: (type, nom, tablette) => require('./alertes').message(type, nom, false, !!(tablette && tablette.parSim)),
    });
  },
});

// Page santé (surveillance.js) : « ok » (200) ou « en panne : … » (503), sans aucune donnée de famille. Une
// vérification Google Cloud l'appelle toutes les 5 min et écrit au Gmail de Tanguy par Google, même si Brevo ou les
// tâches planifiées sont en panne (docs/surveillance/A-FAIRE-UNE-FOIS.md).
// 256 Mio comme « accueil » : tout index.js se charge au démarrage, 128 Mio risquait de manquer (faux « en panne »).
// 3 instances : la vérification Google appelle depuis plusieurs régions en même temps.
exports.sante = onRequest({ maxInstances: 3, memory: '256MiB' }, require('./surveillance').pageSante(db));

// « Mamie Emma a vu vos 5 photos » : une notification à l'auteur quand la tablette marque l'envoi vu (vu-mamie.js, 19/12,
// regroupées sur 2 heures le 23/12). Même déclencheur, sans nouvelle fonction : un proche réagit (❤️, 😂…) à une photo
// ou une vidéo, son auteur reçoit une notification discrète, mise à jour à chaque réaction (23/12).
exports.envoiVu = onDocumentUpdated(
  { document: 'families/{fid}/posts/{pid}', database: BASE_FIRESTORE, region: REGION_FIRESTORE, maxInstances: 3 },
  async (event) => {
    const avant = event.data && event.data.before && event.data.before.data();
    const apres = event.data && event.data.after && event.data.after.data();
    if (!apres) return;
    const vu = require('./vu-mamie');
    const { fid, pid } = event.params;
    // Le cœur de Mamie dit déjà qu'elle a vu : une seule notification quand les deux arrivent ensemble.
    if (vu.nouveauCoeur(avant, apres)) {
      try {
        await vu.coeurDonne({ db, fid, pid, avant, apres });
      } catch (e) {
        logger.error(`Cœur ${fid}/${pid} : notification pas partie`, e.message);
      }
    } else if (!(avant && avant.seenAt) && apres.seenAt) {
      try {
        await vu.envoiVu({ db, fid, pid, avant, apres });
      } catch (e) {
        logger.error(`Envoi vu ${fid}/${pid} : notification pas partie`, e.message);
      }
    }
    if (vu.nouvelleReaction(avant, apres)) {
      try {
        await vu.reactionAjoutee({ db, fid, pid, avant, apres });
      } catch (e) {
        logger.error(`Réaction ${fid}/${pid} : notification pas partie`, e.message);
      }
    }
  });

// Voix des messages et des rappels sur la tablette : son créé une fois, rejoué autant qu'il faut (voix.js).
// Limites contre les abus (limites.js, A12) : comptées à la création seulement, sans lecture de plus ensuite.
const voix = require('./voix');
const limites = require('./limites');
// Mode économie (economie.js) : la voix est en pause, ce n'est pas une panne (pas d'erreur dans le journal, donc pas
// d'alerte Google). La tablette lit avec sa propre voix, comme après un échec.
async function voixEnPause(chemin) {
  if (!(await require('./economie').enEconomie())) return false;
  console.log(`Voix ${chemin} : en pause (mode économie), la tablette lit avec sa propre voix`);
  return true;
}
function voixEchec(e, texte) {
  if (e && e.pause) console.log(texte.replace(/ ÉCHEC .*$/, ' en pause (mode économie)'));
  else console.error(texte);
}
exports.voixEnvoi = onDocumentWritten(
  { document: 'families/{fid}/posts/{pid}', database: BASE_FIRESTORE, region: REGION_FIRESTORE, maxInstances: 3 },
  async (event) => {
    const apres = event.data && event.data.after;
    if (!apres || !apres.exists) return;
    const data = apres.data();
    const chemin = apres.ref.path;
    if (data.type === 'reply') { console.log(`Voix ${chemin} : réponse de la tablette, rien à lire`); return; }
    // Voix coupée par les limites : la tablette lit avec sa propre voix (rien à relire à chaque « vu »).
    if (data.voixCoupee) return;
    const creation = !(event.data.before && event.data.before.exists);
    if (data.type === 'message') {
      // Un message écrit n'a sa voix qu'à sa création : un « vu » ou un bisou arrivé avant la fin du comptage ne
      // doit pas la créer quand même.
      if (!creation && !data.voix) return;
      if (creation && limites.estFrais(data.createdAt)) {
        try {
          const r = await limites.messageCree(db, event.params.fid, data.authorUid);
          if (r.restauration) console.log(`Limites ${chemin} : restauration en cours, non compté`);
          else if (r.bloque) console.log(`Limites ${event.params.fid} : ${r.compteur.messages} messages aujourd'hui, les suivants sont refusés jusqu'à minuit`);
          if (!r.restauration && !r.voix) {
            console.log(`Voix ${chemin} : coupée (${r.compteur.parAuteur[data.authorUid || '?']}e message du jour de ce proche, ${r.compteur.messages} pour la famille)`);
            await apres.ref.update({ voixCoupee: true }).catch(() => null); // envoi effacé entre-temps : rien à faire
            return;
          }
        } catch (e) {
          // Compteur en panne : le message garde sa voix (comme avant), on le note.
          console.error(`Limites ${chemin} : compteur illisible, ${e && e.message ? e.message : e}`);
        }
      }
    }
    if (await voixEnPause(chemin)) return;
    try {
      const fait = await voix.voixDocument(db, apres.ref, data, 'text', data.authorUid, data.authorName);
      // Journal en texte simple (lisible avec « firebase functions:log »), sauf les relectures sans changement.
      if (fait !== 'déjà lu') console.log(`Voix ${chemin} (${data.type || '?'}) : ${fait}`);
    } catch (e) {
      // La tablette lira avec sa propre voix.
      voixEchec(e, `Voix ${chemin} : ÉCHEC ${e && e.message ? e.message : e}`);
    }
  });
// « Bonjour Emma » de la tablette dans la voix Google (Tanguy, 11/12) : créé quand la famille a (ou change) son nom.
// Et la phrase de l'essai du son (voixEssai), pour qu'aucune phrase de la tablette ne garde la voix d'Android.
exports.voixBonjour = onDocumentWritten(
  { document: 'families/{fid}', database: BASE_FIRESTORE, region: REGION_FIRESTORE, maxInstances: 3 },
  async (event) => {
    const apres = event.data && event.data.after;
    if (!apres || !apres.exists) return;
    const avant = event.data.before && event.data.before.exists ? event.data.before.data() : null;
    const data = apres.data();
    // Rien à créer (le cas de presque toutes les écritures de la famille) : pas même une lecture du mode économie.
    if (data.voixEssai && avant && avant.name === data.name && data.voixBonjour) return;
    if (await voixEnPause(apres.ref.path)) return;
    // Phrase de l'essai du son (« Écouter » de l'app famille), même voix Google : une fois par famille, à sa première
    // écriture (les familles d'avant le 11/12 la reçoivent à leur prochain envoi ou réglage).
    if (!data.voixEssai) {
      try {
        const fait = await voix.voixEssai(apres.ref, data);
        if (fait !== 'déjà fait') console.log(`Voix ${apres.ref.path} : ${fait}`);
      } catch (e) {
        // La tablette dira la phrase de l'essai avec sa propre voix.
        voixEchec(e, `Voix ${apres.ref.path} (essai du son) : ÉCHEC ${e && e.message ? e.message : e}`);
      }
    }
    // Rien à refaire si le nom n'a pas bougé et que la voix est déjà là (la famille s'écrit souvent : « rev », réglages).
    if (avant && avant.name === data.name && data.voixBonjour) return;
    try {
      const fait = await voix.voixBonjour(apres.ref, data);
      if (fait !== 'déjà fait') console.log(`Voix ${apres.ref.path} : ${fait}`);
    } catch (e) {
      // La tablette dira « Bonjour » avec sa propre voix.
      voixEchec(e, `Voix ${apres.ref.path} (Bonjour) : ÉCHEC ${e && e.message ? e.message : e}`);
    }
  });
// Carte d'anniversaire de la tablette dite avec la voix Google (Tanguy, 11/12) : créée à l'ajout, refaite si le prénom change.
exports.voixAnniversaire = onDocumentWritten(
  { document: 'families/{fid}/birthdays/{bid}', database: BASE_FIRESTORE, region: REGION_FIRESTORE, maxInstances: 3 },
  async (event) => {
    const apres = event.data && event.data.after;
    if (!apres || !apres.exists) return;
    const data = apres.data();
    if (await voixEnPause(apres.ref.path)) return;
    try {
      const fait = await voix.voixAnniversaire(apres.ref, data);
      if (fait !== 'déjà fait') console.log(`Voix ${apres.ref.path} : ${fait}`);
    } catch (e) {
      // La tablette le dira avec sa propre voix.
      voixEchec(e, `Voix ${apres.ref.path} (anniversaire) : ÉCHEC ${e && e.message ? e.message : e}`);
    }
  });
exports.voixRappel = onDocumentWritten(
  { document: 'families/{fid}/reminders/{rid}', database: BASE_FIRESTORE, region: REGION_FIRESTORE, maxInstances: 3 },
  async (event) => {
    const apres = event.data && event.data.after;
    if (!apres || !apres.exists) return;
    const avant = event.data.before && event.data.before.exists ? event.data.before.data() : null;
    const data = apres.data();
    const fid = event.params.fid;
    let retirerCoupee = false;
    try {
      if (!avant) {
        // Rappel créé : 10 par jour et 30 en cours au plus (l'appli et les règles refusent avant ; ici le secours).
        const r = await limites.rappelCree(db, fid);
        // Rappel remis par une restauration : ni compté, ni effacé.
        let enTrop = !r.restauration && r.enTrop ? `${r.compteur.rappels}e rappel créé aujourd'hui` : '';
        if (!enTrop && !r.restauration) {
          const n = await limites.rappelsEnCours(db, fid);
          if (n > limites.LIMITES.rappelsEnCours) enTrop = `${n} rappels en cours`;
        }
        if (enTrop) {
          console.warn(`Limites ${apres.ref.path} : rappel effacé (${enTrop})`);
          await apres.ref.delete();
          await db.doc(`families/${fid}`).update({ rev: FieldValue.increment(1) }).catch(() => null); // la tablette relit l'agenda
          return;
        }
      } else if (avant.title !== data.title) {
        // Texte changé : nouvelle voix, 20 fois par jour et par famille au plus.
        const r = await limites.rappelModifie(db, fid);
        if (!r.restauration && !r.voix) {
          console.log(`Voix ${apres.ref.path} : coupée (${r.compteur.rappelsModifies}e rappel modifié aujourd'hui)`);
          // L'ancienne voix dirait l'ancien texte : retirée.
          await apres.ref.update({ voix: FieldValue.delete(), voixCoupee: true });
          return;
        }
        retirerCoupee = !!data.voixCoupee;
      } else if (data.voixCoupee) {
        return;
      }
    } catch (e) {
      // Compteur en panne : le rappel garde sa voix (comme avant), on le note.
      console.error(`Limites ${apres.ref.path} : ${e && e.message ? e.message : e}`);
    }
    if (await voixEnPause(apres.ref.path)) return;
    try {
      // Rappels : l'auteur n'est noté que par son prénom, voix Kore.
      const fait = await voix.voixDocument(db, apres.ref, data, 'title', null);
      if (fait !== 'déjà lu') console.log(`Voix ${apres.ref.path} : ${fait}`);
      // Voix revenue (le lendemain) : la marque de voix coupée est retirée, après la nouvelle voix.
      if (retirerCoupee) await apres.ref.update({ voixCoupee: FieldValue.delete() });
    } catch (e) {
      voixEchec(e, `Voix ${apres.ref.path} : ÉCHEC ${e && e.message ? e.message : e}`);
    }
  });
