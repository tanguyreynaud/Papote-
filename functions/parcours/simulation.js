// Simulation du parcours client : les vraies fonctions de functions/index.js tournent ici, sur l'émulateur
// Firestore et l'émulateur d'authentification (lancés par « npm run parcours »), sans rien toucher en ligne.
//
//   Stripe      simulé en mémoire (faux-stripe.js) : rien n'est payé, aucune clé n'est utilisée
//   e-mails     gardés dans boite[] au lieu de partir
//   push        notifications gardées dans notifications[]
//   voix        jamais Google : voixFaites[] note ce qui aurait été lu (limites des messages et rappels, A12)
//   Storage     fichiers simulés (seules les suppressions comptent ici)
//   horloge     avancer(jours) fait passer le temps pour Date.now() (rappels, 30 jours, restitution…)
//
// Les déclencheurs Firestore (onDocumentCreated…) sont rejoués comme en ligne : la simulation écoute
// la base et appelle chaque déclencheur avec l'état avant/après. calme() attend que tout soit fini :
// déclencheurs, événements Stripe envoyés au webhook, et leurs suites. Une erreur dans un déclencheur
// ou un webhook refusé est notée dans erreurs[] : les tests vérifient qu'il n'y en a aucune.

// Essais : l'e-mail « en route » part sans attendre le délai d'« Annuler » (index.js toujoursDepose), sauf réglage.
if (process.env.PAPOTE_DELAI_MAIL_ENVOI == null) process.env.PAPOTE_DELAI_MAIL_ENVOI = '0';
const http = require('node:http');
const path = require('node:path');

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  throw new Error('Lancez les tests du parcours avec « npm run parcours » (émulateurs Firestore et Auth).');
}

// ---------- Réglages, comme functions/.env et les secrets en ligne (valeurs factices) ----------
Object.assign(process.env, {
  GCLOUD_PROJECT: process.env.GCLOUD_PROJECT || 'demo-papote',
  STRIPE_SECRET: 'sk_test_simulation',
  STRIPE_WEBHOOK_SECRET: 'whsec_simulation',
  MAIL_MOT_DE_PASSE: 'simulation',
  MAIL_SMTP: 'smtp.simulation:465:papote',
  MAIL_EXPEDITEUR: 'Papote <contact@mapapote.fr>',
  SITE_VITRINE: 'https://mapapote.fr',
  ESSAI_EMPREINTE: require('node:crypto').createHash('sha256').update('code-des-essais').digest('hex'),
  COMMANDES_OUVERTES: 'oui', // comme après le lancement ; fermées : accueil-stock.parcours.js
  ANTHROPIC_API_KEY: 'simulation',
  SENDCLOUD_API: 'simulation:simulation',
  FACTURES_MOT_DE_PASSE: 'simulation',
  BREVO_WEBHOOK_SECRET: 'cle-brevo-simulation',
});

// Boîte des factures vide par défaut (un parcours peut poser la sienne) : aucune connexion vers l'extérieur. Un essai qui
// donne une boîte de cette machine (FACTURES_IMAP 127.0.0.1:…, un port fermé) garde la vraie connexion.
const imap = require.resolve('imapflow', { paths: [`${__dirname}/..`] });
if (!require.cache[imap]) {
  const { ImapFlow: VraieBoite } = require(imap);
  require.cache[imap] = { id: imap, loaded: true, exports: { ImapFlow: class {
    constructor(options) { if (/^(127\.0\.0\.1|localhost):/.test(process.env.FACTURES_IMAP || '')) return new VraieBoite(options); }
    async connect() {}
    async list() { return []; }
    async getMailboxLock() { return { release() {} }; }
    async search() { return []; }
    async logout() {}
    on() {}
    close() {}
  } } };
}
const erreurs = [];

// ---------- Compteur de lectures et d'écritures Firestore, par fonction ----------
// Chaque fonction (déclencheur, tâche planifiée, onCall, onRequest) tourne dans son propre contexte : les
// requêtes Firestore qu'elle envoie (commit, batchGetDocuments, runQuery, runAggregationQuery) lui sont
// comptées. Les lectures de la simulation elle-même (écoutes, s.lire, s.db) ne comptent pas : c'est le coût
// du serveur en ligne qu'on mesure (cout.parcours.js). compteur.bilan() : { fonction: { appels, lectures,
// ecritures, suppressions } }.
const { AsyncLocalStorage } = require('node:async_hooks');
const contexteFonction = new AsyncLocalStorage();
const compteur = { parFonction: new Map(), actif: false };
function compterPour(nom) {
  if (!compteur.actif) return null;
  if (!compteur.parFonction.has(nom)) compteur.parFonction.set(nom, { appels: 0, lectures: 0, ecritures: 0, suppressions: 0 });
  return compteur.parFonction.get(nom);
}
function compter(champ, n = 1) {
  const ctx = contexteFonction.getStore();
  const c = compterPour(ctx ? ctx.fonction : 'simulation');
  if (c) c[champ] += n;
}
function enFonction(nom, f) {
  const c = compterPour(nom);
  if (c) c.appels += 1;
  return contexteFonction.run({ fonction: nom }, f);
}
compteur.activer = () => { compteur.actif = true; compteur.parFonction.clear(); };
compteur.arreter = () => { compteur.actif = false; };
compteur.bilan = () => Object.fromEntries([...compteur.parFonction].filter(([n]) => n !== 'simulation'));
{
  const { Firestore } = require('@google-cloud/firestore');
  const vraiRequest = Firestore.prototype.request;
  Firestore.prototype.request = function request(methodName, requete, ...reste) {
    if ((methodName === 'commit' || methodName === 'batchWrite') && requete && requete.writes) {
      const suppressions = requete.writes.filter((w) => w.delete).length;
      compter('suppressions', suppressions);
      compter('ecritures', requete.writes.length - suppressions);
      // COUT_DETAIL=1 : les chemins écrits par chaque fonction (pour comprendre une écriture de trop).
      if (process.env.COUT_DETAIL) {
        const ctx = contexteFonction.getStore();
        const c = compterPour(ctx ? ctx.fonction : 'simulation');
        if (c) (c.chemins = c.chemins || []).push(...requete.writes.map((w) => ((w.update || w.delete || {}).name || w.delete || '?').toString().replace(/^.*\/documents\//, '').replace(/\/[^/]+$/, '/*')));
      }
    }
    return vraiRequest.call(this, methodName, requete, ...reste);
  };
  const vraiRequestStream = Firestore.prototype.requestStream;
  Firestore.prototype.requestStream = function requestStream(methodName, bidi, requete, ...reste) {
    const promesse = vraiRequestStream.call(this, methodName, bidi, requete, ...reste);
    if (methodName === 'batchGetDocuments' && requete && requete.documents) compter('lectures', requete.documents.length);
    if (methodName === 'runAggregationQuery') compter('lectures', 1);
    if (methodName !== 'runQuery' || !contexteFonction.getStore()) return promesse;
    // Une requête coûte une lecture par document rendu, et au moins une.
    const ctx = contexteFonction.getStore();
    return promesse.then((flux) => {
      let n = 0;
      flux.on('data', (morceau) => { if (morceau && morceau.document) n += 1; });
      flux.on('end', () => { contexteFonction.run(ctx, () => compter('lectures', Math.max(1, n))); });
      return flux;
    });
  };
}

// ---------- Horloge ----------
const vraiMaintenant = Date.now.bind(Date);
let decalage = 0;
Date.now = () => vraiMaintenant() + decalage;
const JOUR = 24 * 3600 * 1000;
function avancer(jours) {
  decalage += Math.round(jours * JOUR);
}

// Les sonneries insistent toutes les 12 s (appels.js) : en simulation, tout de suite.
const vraiSetTimeout = global.setTimeout;
global.setTimeout = (f, ms, ...args) => vraiSetTimeout(f, ms === 12_000 ? 5 : ms, ...args);

// ---------- Faux services ----------
const { creerFauxStripe } = require('./faux-stripe');
const stripe = creerFauxStripe(() => Date.now());
const resoudre = (m) => require.resolve(m, { paths: [path.join(__dirname, '..')] });
// VRAI Stripe de test (vrai-stripe.reel.js seulement) : STRIPE_REEL = clé secrète d'un bac à sable Stripe SANS webhook
// (jamais le compte de test relié au vrai serveur). Les fonctions parlent alors au vrai Stripe ; les événements sont
// relus chez Stripe et envoyés au webhook local, signés avec un secret propre à cette simulation (stripeReel ci-dessous).
const STRIPE_REEL = process.env.STRIPE_REEL || '';
let stripeReel = null;
if (STRIPE_REEL) {
  if (!/^sk_test_/.test(STRIPE_REEL)) throw new Error('STRIPE_REEL doit être une clé de TEST (sk_test_…), jamais une clé réelle.');
  process.env.STRIPE_SECRET = STRIPE_REEL;
  process.env.STRIPE_WEBHOOK_SECRET = `whsec_simulation_${require('node:crypto').randomBytes(12).toString('hex')}`;
  stripeReel = {
    api: new (require(resoudre('stripe')))(STRIPE_REEL),
    // Objets de CE parcours (sessions, clients, abonnements…) : seuls leurs événements sont envoyés au webhook.
    nos: new Set(),
    envoyes: new Set(),
    depuis: Math.floor(Date.now() / 1000) - 5,
  };
}
// Le client Stripe est créé une fois puis gardé (index.js, gestion.js) : la clé n'est lue qu'au premier appel. Chaque
// usage vérifie donc que la fonction en cours déclare STRIPE_SECRET (en ligne, sans lui, la clé serait vide).
// webhooks (vérification de signature) ne se sert pas de la clé.
const surveillerStripe = (client) => new Proxy(client, {
  get(cible, cle, recepteur) {
    if (typeof cle === 'string' && cle !== 'webhooks' && !cle.startsWith('_')) secretNonDeclare('STRIPE_SECRET');
    return Reflect.get(cible, cle, recepteur);
  },
});
{
  const VraiStripe = STRIPE_REEL ? require(resoudre('stripe')) : null;
  require.cache[resoudre('stripe')] = {
    id: resoudre('stripe'), filename: resoudre('stripe'), loaded: true,
    // eslint-disable-next-line prefer-arrow-callback
    exports: function Stripe(cle) { return surveillerStripe(VraiStripe ? new VraiStripe(cle) : stripe.api); },
  };
}

const boite = [];
const mail = require('../mail');
// Seul l'envoi lui-même est remplacé : le tri des e-mails de confort (mail.envoyer, quota-courriels.js) tourne pour de vrai.
// Le compteur du quota Brevo (interne/courriels-…) n'avance pas en simulation : un scénario le remplit lui-même.
// reglages.mailsEnPanne = n : les n prochains envois échouent (Brevo en panne ou qui refuse, courriels-perdus.js).
mail.expedier = async ({ a, contenu, motDePasse, expediteur }) => {
  // Comme le vrai : sans mot de passe (secret non déclaré par la fonction), rien ne part.
  if (!motDePasse || !expediteur) throw new Error('E-mails non configurés (MAIL_EXPEDITEUR, MAIL_MOT_DE_PASSE).');
  if (reglages.mailsEnPanne > 0) {
    reglages.mailsEnPanne -= 1;
    throw new Error('Simulation : serveur SMTP injoignable');
  }
  // A4 (Tanguy 12/11/2026) : la désinscription n'est que sur les e-mails d'information (mail.MARKETING). Un e-mail de
  // service (commande, paiement, livraison, SOS…) qui en porterait une est une erreur, dans chaque scénario.
  const entetes = contenu.headers || {};
  if (!mail.estMarketing(contenu) && (entetes['List-Unsubscribe'] || entetes['List-Unsubscribe-Post'] || /\/desinscription|Se désinscrire/.test(`${contenu.html}\n${contenu.text}`))) {
    erreurs.push(`E-mail de service avec une désinscription : « ${contenu.subject} » à ${a}`);
  }
  boite.push({ a, sujet: contenu.subject, texte: contenu.text, le: Date.now(), entetes, pieces: (contenu.attachments || []).map((p) => p.filename) });
};

const notifications = [];
const push = require('../push');
// reglages.telephones = false : aucun téléphone n'a de notifications (appli pas installée, refusées).
// reglages.pushEnPanne = n : les n prochains envois échouent (service de notifications injoignable).
require('../heures')._forcer(true);
const reglages = { telephones: true, pushEnPanne: 0, mailsEnPanne: 0, voixEcrite: false };
push.envoyer = async (db, fid, uids, data) => {
  if (reglages.pushEnPanne > 0) {
    reglages.pushEnPanne -= 1;
    throw new Error('Simulation : service de notifications injoignable');
  }
  notifications.push({ fid, uids: [...uids], ...data });
  return reglages.telephones ? uids.length : 0;
};

// Voix : jamais Google. voixFaites[] garde le chemin de chaque document qui aurait reçu sa voix (limites.js, A12).
// reglages.voixEcrite = true : la fausse voix est aussi écrite sur le document, comme en ligne (« déjà lu » ensuite).
const voixFaites = [];
const vraieVoix = require('../voix');
vraieVoix.voixDocument = async (db, ref, data, champ) => {
  let texte = vraieVoix.texteDe(data, champ);
  if (!texte && data.type === 'photo') texte = vraieVoix.motParDefaut(ref.id);
  if (!texte) return 'rien à lire';
  if (data.voix && data.voix.texte === texte) return 'déjà lu';
  voixFaites.push(ref.path);
  if (reglages.voixEcrite) await ref.update({ voix: { url: 'https://simulation/voix.mp3', texte, nom: 'simulation' } });
  return null;
};
// Voix du « Bonjour » de la tablette : jamais Google non plus.
vraieVoix.voixBonjour = async (ref, data) => {
  const texte = vraieVoix.texteBonjour(data && data.name);
  if (data && data.voixBonjour && data.voixBonjour.texte === texte) return 'déjà fait';
  if (reglages.voixEcrite) await ref.update({ voixBonjour: { url: 'https://simulation/bonjour.mp3', texte } });
  return 'simulation';
};
// Phrase de l'essai du son (« Écouter ») : jamais Google non plus.
vraieVoix.voixEssai = async (ref, data) => {
  if (data && data.voixEssai && data.voixEssai.texte === vraieVoix.TEXTE_ESSAI) return 'déjà fait';
  if (reglages.voixEcrite) await ref.update({ voixEssai: { url: 'https://simulation/essai.mp3', texte: vraieVoix.TEXTE_ESSAI } });
  return 'simulation';
};

vraieVoix.voixAnniversaire = async (ref, data) => {
  const texte = vraieVoix.texteAnniversaire(data && data.name);
  if (!texte || (data.voix && data.voix.texte === texte)) return 'déjà fait';
  if (reglages.voixEcrite) await ref.update({ voix: { url: 'https://simulation/anniversaire.mp3', texte } });
  return 'simulation';
};

// Faux Sendcloud : offres Mondial Relay (dont le retour « QR » sans impression), annonce des retours,
// étiquettes, suivi et annulation. sendcloud.colis : les colis créés, par id.
// sendcloud.panne = true : toutes les requêtes reçoivent une erreur 503 (Sendcloud en panne).
const sendcloud = { colis: new Map(), prochain: 1, sansQr: false, panne: false };
const KG = { min: { value: '0', unit: 'kg' }, max: { value: '30', unit: 'kg' } };
function fauxSendcloud(url, options = {}) {
  const chemin = new URL(url).pathname.replace(/^\/api\/v[23]/, '');
  const json = (corps, statut = 200) => new Response(JSON.stringify(corps), { status: statut, headers: { 'content-type': 'application/json' } });
  const corps = options.body ? JSON.parse(options.body) : null;
  if (sendcloud.panne) {
    return json({ error: { message: 'Service Unavailable' } }, 503);
  }
  if (chemin === '/shipping-options') {
    const f = (corps && corps.functionalities) || {};
    const offres = [{ code: 'mondial_relay:retour', carrier: { code: 'mondial_relay' }, functionalities: { returns: true }, weight: KG }];
    if (!sendcloud.sansQr) offres.push({ code: 'mondial_relay:retour-qr', carrier: { code: 'mondial_relay' }, functionalities: { returns: true, labelless: true }, weight: KG });
    // Envoi vers un point relais (étiquette d'envoi, tablette de remplacement).
    offres.push({ code: 'mondial_relay:relais', carrier: { code: 'mondial_relay' }, functionalities: { last_mile: 'service_point' }, weight: KG });
    return json({ data: offres.filter((o) => !f.labelless || o.functionalities.labelless) });
  }
  if (chemin === '/returns/announce-synchronously') {
    const id = sendcloud.prochain++;
    sendcloud.colis.set(id, { id, de: corps.from_address, livraison: corps.delivery_option, offre: corps.ship_with.shipping_option_code, statut: 1000, annule: false });
    return json({ return_id: id, parcel_id: id });
  }
  if (chemin === '/shipments/announce') {
    const id = sendcloud.prochain++;
    sendcloud.colis.set(id, { id, vers: corps.to_address, relais: corps.to_service_point || null, sens: 'aller', statut: 1000, annule: false });
    return json({ data: { parcels: [{ id, tracking_number: `MR${id}`, tracking_url: `https://suivi/MR${id}` }] } });
  }
  let m = chemin.match(/^\/parcels\/(\d+)\/documents\/label$/);
  if (m) return new Response(Buffer.from(`etiquette ${m[1]}`), { status: 200 });
  m = chemin.match(/^\/parcels\/(\d+)\/cancel$/);
  if (m) {
    const c = sendcloud.colis.get(Number(m[1]));
    if (c) c.annule = true;
    return json({ status: 'cancelled' });
  }
  m = chemin.match(/^\/parcels\/(\d+)$/);
  if (m) {
    const c = sendcloud.colis.get(Number(m[1]));
    if (!c) return json({}, 404);
    return json({ parcel: { tracking_number: `MR${c.id}`, tracking_url: `https://suivi/MR${c.id}`, status: { id: c.statut, message: c.statut === 1000 ? 'Ready to send' : 'En route' } } });
  }
  return json({ error: { message: `faux Sendcloud : ${chemin} inconnu` } }, 404);
}

// Coordonnées de la commune du point relais (installation.js) : réponse fixe, sans internet.
const vraiFetch = global.fetch;
global.fetch = async (url, options) => {
  if (String(url).startsWith('https://panel.sendcloud.sc/')) return fauxSendcloud(String(url), options);
  // PDF des factures et avoirs Stripe (copie chez Papote, factures-vente.js) ; pdfEnPanne : Stripe ne le donne pas.
  if (String(url).startsWith('https://pay.stripe.test/')) {
    if (reglages.pdfEnPanne > 0) { reglages.pdfEnPanne -= 1; return new Response('Erreur', { status: 502 }); }
    return new Response(Buffer.from(`%PDF-1.4 faux PDF ${url}`), { headers: { 'content-type': 'application/pdf' } });
  }
  if (String(url).startsWith('https://geo.api.gouv.fr/')) {
    return new Response(JSON.stringify([{ nom: 'Saint-Martin-de-Valamas', centre: { coordinates: [4.37, 44.94] } }]));
  }
  // Les deux fichiers de version, relus chaque heure par la surveillance des mises à jour (maj-tablettes.js).
  // reglages.majStable / majTest : numéro publié (nom « 2.99.<numéro> ») ; majEnPanne : les fichiers ne répondent pas.
  if (String(url) === 'https://papote-maj.web.app/version.json' || String(url) === 'https://papote-maj.web.app/version-test.json') {
    if (reglages.majEnPanne) return new Response('Erreur', { status: 503 });
    const stable = reglages.majStable ?? 120;
    const code = String(url).endsWith('version-test.json') ? (reglages.majTest ?? stable) : stable;
    return new Response(JSON.stringify({ versionCode: code, versionName: `2.99.${code}`, sha256: 'f'.repeat(64),
      url: `https://raw.githubusercontent.com/tanguyreynaud/Papote-/${'c'.repeat(40)}/installation/Papote.apk` }));
  }
  // Gabarit de la page d'accueil (fonction accueil) : le vrai fichier du site.
  if (String(url) === 'https://mapapote.fr/accueil.html') {
    return new Response(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', '..', 'vitrine', 'accueil.html'), 'utf8'));
  }
  if (/^https?:\/\/(127\.0\.0\.1|localhost)/.test(String(url))) return vraiFetch(url, options);
  throw new Error(`Simulation : pas d'internet (${url})`);
};

const admin = require('firebase-admin');
const fichiersEffaces = [];
const fichiersGardes = []; // chemins enregistrés dans Storage (copies des factures…)
const contenus = new Map(); // chemin → contenu enregistré, relu par download
const faussePoubelle = {
  deleteFiles: async ({ prefix }) => { fichiersEffaces.push(prefix); },
  getFiles: async () => [[]],
  file: (nom) => ({ name: nom, getMetadata: async () => [{}], delete: async () => { fichiersEffaces.push(nom); }, save: async (contenu) => { fichiersGardes.push(nom); contenus.set(nom, contenu); }, download: async () => [contenus.get(nom)], getSignedUrl: async () => ['https://simulation'] }),
};
Object.defineProperty(admin, 'storage', { value: () => ({ bucket: () => faussePoubelle }), configurable: true });

// Journaux des fonctions : gardés au lieu d'être affichés. Un logger.error compte comme une erreur
// (e-mail non parti, remboursement refusé…) ; les avertissements restent dans journal[].
const journal = [];
const logger = require('firebase-functions/logger');
const formater = (args) => args.map((x) => (x instanceof Error ? x.message : typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' ');
for (const niveau of ['debug', 'log', 'info', 'warn']) logger[niveau] = (...args) => journal.push(`${niveau} : ${formater(args)}`);
logger.error = (...args) => {
  journal.push(`error : ${formater(args)}`);
  erreurs.push(`logger.error : ${formater(args)}`);
};

// ---------- Les vraies fonctions ----------
const fonctions = require('../index');

// ---------- Secrets : seulement ceux que la fonction déclare, comme en ligne ----------
// En ligne, une fonction ne reçoit que les secrets de sa liste « secrets: [...] » ; un autre secret lu vaut ""
// (avertissement seulement) : l'e-mail ou Stripe tombe en panne sans bruit. Accroc vécu le 05/12 :
// jumelageAutomatique ne déclarait pas MAIL_MOT_DE_PASSE, les alertes de jumelage ne partaient jamais.
// Ici, un secret lu par une fonction qui ne le déclare pas vaut "" ET compte comme une erreur du scénario.
// Une tâche regroupée (s.tache('restitutions')) a les secrets de tachesHoraires, qui la lance en ligne.
const secretsLus = [];
const declares = (nom) => {
  const f = fonctions[nom] || (fonctions.tachesHoraires && fonctions.tachesHoraires.taches && fonctions.tachesHoraires.taches[nom] ? fonctions.tachesHoraires : null);
  if (!f || !f.__endpoint) return null; // la simulation elle-même (préparation des scénarios)
  return (f.__endpoint.secretEnvironmentVariables || []).map((x) => x.key);
};
// Vrai si la fonction en cours ne déclare pas ce secret (noté une fois par scénario, et compté comme erreur).
function secretNonDeclare(secret) {
  const ctx = contexteFonction.getStore();
  const liste = ctx ? declares(ctx.fonction) : null;
  if (!liste || liste.includes(secret)) return false;
  const message = `Secret ${secret} lu par ${ctx.fonction} sans être déclaré (en ligne il vaudrait "") : ajouter ${secret} à « secrets: [...] » de ${ctx.fonction}`;
  if (!secretsLus.includes(message)) {
    secretsLus.push(message);
    erreurs.push(message);
  }
  return true;
}
{
  const SecretParam = Object.getPrototypeOf(require('firebase-functions/params').defineSecret('SIMULATION')).constructor;
  const vraieValeur = SecretParam.prototype.runtimeValue;
  SecretParam.prototype.runtimeValue = function runtimeValue() {
    return secretNonDeclare(this.name) ? '' : vraieValeur.call(this);
  };
}
const db = require('../base').db();
const { FieldValue, Timestamp } = require('firebase-admin/firestore');

// ---------- Déclencheurs Firestore rejoués ----------
const DECLENCHEURS = [
  { chemin: 'families/{fid}', creation: ['nouvelleFamille'], modification: ['badgeFamille'], ecriture: ['voixBonjour'] },
  // suppression : procheRetire (anniversaire du proche parti, e-mail s'il a été retiré). L'auteur de la suppression
  // n'est pas connu ici (pas d'authId) : jamais d'e-mail « retiré de la famille » en simulation (retrait-proche.test.js).
  { chemin: 'families/{fid}/members/{uid}', creation: ['nouveauMembre'], modification: ['membreAccepte'], ecriture: ['compterProches', 'badgeMembre'], suppression: ['procheRetire'] },
  { chemin: 'families/{fid}/members/{uid}/private/push', ecriture: ['telephoneAppels', 'jetonUnique'] },
  { chemin: 'families/{fid}/posts/{pid}', creation: ['quotaEnvois'], ecriture: ['voixEnvoi'], suppression: ['menageEnvoiSupprime'] },
  { chemin: 'families/{fid}/reminders/{rid}', ecriture: ['voixRappel'] },
  { chemin: 'families/{fid}/birthdays/{bid}', ecriture: ['voixAnniversaire'] },
  { chemin: 'families/{fid}/calls/{cid}', creation: ['appelsSonnerie'], modification: ['appelsManques'] },
  { chemin: 'commandes/{id}', modification: ['commandeModifiee'] },
  { chemin: 'stock/{id}', modification: ['stockRelie'] },
  { chemin: 'pairings/{code}', creation: ['jumelageAutomatique'], modification: ['gestionJumelage', 'simInstallation'] },
];

function correspond(modele, chemin) {
  const a = modele.split('/');
  const b = chemin.split('/');
  if (a.length !== b.length) return null;
  const params = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith('{')) params[a[i].slice(1, -1)] = b[i];
    else if (a[i] !== b[i]) return null;
  }
  return params;
}

const enCours = new Set();
let derniereActivite = Date.now();
const absent = (ref) => ({ exists: false, ref, id: ref.id, data: () => undefined, get: () => undefined });

function lancer(nom, evenement) {
  const p = Promise.resolve()
    .then(() => enFonction(nom, () => fonctions[nom].run(evenement)))
    .catch((e) => erreurs.push(`${nom} (${evenement.chemin}) : ${e && e.stack ? e.stack : e}`))
    .finally(() => { enCours.delete(p); derniereActivite = vraiMaintenant(); });
  enCours.add(p);
}

function changement(avant, apres, ref) {
  const chemin = ref.path;
  derniereActivite = vraiMaintenant();
  for (const d of DECLENCHEURS) {
    const params = correspond(d.chemin, chemin);
    if (!params) continue;
    const change = { before: avant || absent(ref), after: apres || absent(ref) };
    // time : heure de l'écriture selon le serveur (horloge réelle, comme les heures serverTimestamp de l'émulateur),
    // comme les événements en ligne (base.js, restaurationEnCours).
    const time = new Date(vraiMaintenant()).toISOString();
    if (!avant && apres) (d.creation || []).forEach((n) => lancer(n, { data: apres, params, chemin, time }));
    if (avant && apres) (d.modification || []).forEach((n) => lancer(n, { data: change, params, chemin, time }));
    if (avant && !apres) (d.suppression || []).forEach((n) => lancer(n, { data: avant, params, chemin, time }));
    (d.ecriture || []).forEach((n) => lancer(n, { data: change, params, chemin, time }));
  }
}

const ecoutes = [];
function ecouter() {
  const requetes = [
    db.collection('families'), db.collectionGroup('members'), db.collectionGroup('posts'),
    db.collectionGroup('reminders'), db.collectionGroup('calls'), db.collectionGroup('private'), db.collection('commandes'), db.collection('pairings'), db.collection('stock'),
  ];
  return Promise.all(requetes.map((q) => new Promise((pret, rate) => {
    const connus = new Map();
    let premier = true;
    ecoutes.push(q.onSnapshot((snap) => {
      for (const c of snap.docChanges()) {
        const chemin = c.doc.ref.path;
        const avant = connus.get(chemin) || null;
        if (c.type === 'removed') connus.delete(chemin);
        else connus.set(chemin, c.doc);
        if (!premier) changement(avant, c.type === 'removed' ? null : c.doc, c.doc.ref);
      }
      if (premier) {
        premier = false;
        pret();
      }
    }, rate));
  })));
}

// ---------- Webhook Stripe et requêtes HTTP (site vitrine) ----------
const express = require('express');
let serveur;
let adresse;

function demarrerServeur() {
  const app = express();
  app.use(express.raw({ type: '*/*', limit: '1mb' }));
  app.all('/:nom', (req, res) => {
    req.rawBody = req.body;
    try {
      req.body = req.body && req.body.length ? JSON.parse(req.body.toString('utf8')) : {};
    } catch (e) {
      req.body = {};
    }
    const f = fonctions[req.params.nom];
    if (!f) return res.status(404).send('fonction inconnue');
    // Suivie comme un déclencheur : le travail fait APRÈS la réponse (e-mail « C'est noté »…) compte pour calme().
    const p = Promise.resolve()
      .then(() => enFonction(req.params.nom, () => f(req, res)))
      .catch((e) => { if (!res.headersSent) res.status(500).send(String(e && e.message)); })
      .finally(() => { enCours.delete(p); derniereActivite = vraiMaintenant(); });
    enCours.add(p);
    return p;
  });
  return new Promise((pret) => {
    serveur = http.createServer(app).listen(0, '127.0.0.1', () => {
      adresse = `http://127.0.0.1:${serveur.address().port}`;
      pret();
    });
  });
}

// GET ou POST vers une fonction « onRequest » ; les redirections ne sont pas suivies.
// depuis : adresse internet qui se connecte vraiment. Comme le frontal de Google, elle est AJOUTÉE à la fin de
// X-Forwarded-For, après ce que le visiteur a pu écrire lui-même dans cet en-tête (audit 8, N1).
async function requete(nom, { query = {}, corps, entetes = {}, depuis = '203.0.113.9' } = {}) {
  const url = `${adresse}/${nom}?${new URLSearchParams(query)}`;
  const xff = [entetes['x-forwarded-for'], depuis].filter(Boolean).join(', ');
  const r = await vraiFetch(url, {
    method: corps ? 'POST' : 'GET', redirect: 'manual',
    headers: { ...(corps ? { 'content-type': 'application/json' } : {}), ...entetes, 'x-forwarded-for': xff },
    body: corps == null ? undefined : typeof corps === 'string' ? corps : JSON.stringify(corps),
  });
  const texte = await r.text();
  let json = null;
  try { json = JSON.parse(texte); } catch (e) { /* page ou texte */ }
  return { statut: r.status, redirection: r.headers.get('location'), texte, json, entetes: Object.fromEntries(r.headers) };
}

// Vrai Stripe : un événement est « à nous » s'il touche un objet de ce parcours (session, client, abonnement,
// facture…). Les objets liés y sont ajoutés au fur et à mesure.
function evenementANous(ev) {
  const o = (ev.data && ev.data.object) || {};
  const liens = [o.id, o.customer, o.subscription, o.invoice, o.payment_intent, o.checkout_session].filter((x) => typeof x === 'string');
  if (!liens.some((x) => stripeReel.nos.has(x))) return false;
  liens.forEach((x) => stripeReel.nos.add(x));
  return true;
}

// Vrai Stripe : relit chez Stripe les événements de ce parcours pas encore envoyés, et les envoie au webhook local
// dans l'ordre, signés comme le ferait Stripe. Rend le nombre envoyé.
async function relayerVraisEvenements() {
  const { api } = stripeReel;
  const tous = [];
  for await (const ev of api.events.list({ created: { gte: stripeReel.depuis }, limit: 100 })) tous.push(ev);
  tous.sort((x, y) => x.created - y.created || (x.id < y.id ? -1 : 1));
  let n = 0;
  // Deux passes : un événement peut nommer un objet que seul un événement plus récent relie au parcours.
  for (let passe = 0; passe < 2; passe += 1) {
    for (const ev of tous) {
      if (stripeReel.envoyes.has(ev.id) || !evenementANous(ev)) continue;
      stripeReel.envoyes.add(ev.id);
      const corps = JSON.stringify(ev);
      const signature = api.webhooks.generateTestHeaderString({ payload: corps, secret: process.env.STRIPE_WEBHOOK_SECRET });
      const r = await requete('stripeWebhook', { corps, entetes: { 'stripe-signature': signature } });
      if (r.statut !== 200) erreurs.push(`Webhook ${ev.type} (vrai Stripe) refusé (${r.statut}) : ${r.texte}`);
      n += 1;
    }
  }
  return n;
}

// Événements Stripe en attente : envoyés au webhook, un par un, comme Stripe.
async function envoyerEvenementsStripe() {
  if (stripeReel) {
    const n = await relayerVraisEvenements();
    if (n) derniereActivite = vraiMaintenant();
    return n;
  }
  let n = 0;
  while (stripe.etat.evenements.length) {
    const ev = stripe.etat.evenements.shift();
    const r = await requete('stripeWebhook', { corps: ev, entetes: { 'stripe-signature': 'faux' } });
    if (r.statut !== 200) erreurs.push(`Webhook ${ev.type} refusé (${r.statut}) : ${r.texte}`);
    n += 1;
  }
  if (n) derniereActivite = vraiMaintenant();
  return n;
}

// Attend que plus rien ne bouge : déclencheurs finis, webhooks envoyés, et aucune écriture depuis 250 ms.
async function calme(maxMs = stripeReel ? 120_000 : 30_000) {
  const debut = vraiMaintenant();
  let dernierRelais = 0;
  for (;;) {
    // Vrai Stripe : relu au plus toutes les 1,5 s (ses événements arrivent un peu après l'appel qui les crée).
    if (!stripeReel || vraiMaintenant() - dernierRelais > 1500) {
      await envoyerEvenementsStripe();
      dernierRelais = vraiMaintenant();
    }
    if (enCours.size) await Promise.allSettled([...enCours]);
    await new Promise((r) => vraiSetTimeout(r, 60));
    const tranquille = vraiMaintenant() - derniereActivite > (stripeReel ? 4000 : 250);
    // Vrai Stripe : ses événements arrivent un peu après le geste ; au moins 6 s d'écoute à chaque calme().
    if (!enCours.size && !stripe.etat.evenements.length && tranquille && (!stripeReel || vraiMaintenant() - debut > 6000)) return;
    if (vraiMaintenant() - debut > maxMs) throw new Error(`La simulation ne se calme pas (${enCours.size} déclencheur(s) en cours).`);
  }
}

// ---------- Comptes et appels « onCall » ----------
const comptes = new Map();
async function compte(prenom, email, { admin: estAdmin = false } = {}) {
  const uid = `u-${prenom.toLowerCase()}-${Math.random().toString(36).slice(2, 8)}`;
  await admin.auth().createUser({ uid, email, emailVerified: true, displayName: prenom });
  const c = { uid, email, prenom, admin: estAdmin };
  comptes.set(uid, c);
  return c;
}

// Appelle une fonction onCall comme l'appli : request.auth vient du compte connecté.
function appeler(nom, data, qui) {
  const auth = qui ? {
    uid: qui.uid,
    token: { email: qui.email, email_verified: true, firebase: { sign_in_provider: 'password' }, ...(qui.admin ? { admin: true } : {}), ...(qui.billet ? { billet: true } : {}) },
  } : undefined;
  return enFonction(nom, () => fonctions[nom].run({ data, auth, rawRequest: { headers: {} } }));
}

// Tâche planifiée lancée tout de suite : une fonction onSchedule (alertesTablettes, tachesHoraires) ou une des tâches
// regroupées dans tachesHoraires (taches.js), lancée seule et comptée sous son propre nom.
const tache = (nom) => enFonction(nom, () => (fonctions[nom]
  ? fonctions[nom].run({ scheduleTime: new Date(Date.now()).toISOString() })
  : fonctions.tachesHoraires.taches[nom]()));

// ---------- Base ----------
// Vidage complet par l'API de l'émulateur (plus sûr que recursiveDelete pendant que la simulation écoute).
async function viderBase() {
  const projet = process.env.GCLOUD_PROJECT;
  for (const base of ['(default)', require('../base').BASE_FIRESTORE]) {
    const r = await vraiFetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${projet}/databases/${base}/documents`, { method: 'DELETE' });
    if (!r.ok) throw new Error(`Émulateur Firestore : vidage refusé (${r.status})`);
  }
  const r = await vraiFetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/${projet}/accounts`, { method: 'DELETE' });
  if (!r.ok) throw new Error(`Émulateur Auth : vidage refusé (${r.status})`);
}

const lire = async (chemin) => (await db.doc(chemin).get()).data();

// Vrai Stripe : jamais un compte qui a un webhook (le compte de test actuel en a un vers le vrai serveur : chaque
// paiement d'essai y créerait une vraie commande dans la vraie base).
async function bacASableSansWebhook() {
  const { data } = await stripeReel.api.webhookEndpoints.list({ limit: 10 });
  if (data.length) {
    throw new Error(`Ce compte Stripe a ${data.length} webhook(s) (${data.map((w) => new URL(w.url).host).join(', ')}) : `
      + 'les paiements d\'essai partiraient vers un vrai serveur. Utilisez la clé d\'un bac à sable Stripe sans webhook.');
  }
}

async function demarrer() {
  if (stripeReel) await bacASableSansWebhook();
  await demarrerServeur();
  await ecouter();
}

async function arreter() {
  ecoutes.forEach((stop) => stop());
  if (serveur) await new Promise((r) => serveur.close(r)); // rien démarré : tous les essais du fichier écartés par le filtre
  await Promise.all(admin.apps.map((a) => a.delete()));
}

// Remet la simulation à zéro entre deux scénarios.
async function remettreAZero() {
  await calme();
  await viderBase();
  await calme();
  stripe.vider();
  boite.length = 0;
  notifications.length = 0;
  erreurs.length = 0;
  secretsLus.length = 0;
  journal.length = 0;
  fichiersEffaces.length = 0;
  sendcloud.colis.clear();
  sendcloud.sansQr = false;
  sendcloud.panne = false;
  decalage = 0;
  require('../heures')._forcer(true); // les essais ne dépendent pas de l'heure ; _forcer(false) joue la nuit
  reglages.telephones = true;
  reglages.pushEnPanne = 0;
  reglages.mailsEnPanne = 0;
  reglages.voixEcrite = false;
  voixFaites.length = 0;
  reglages.pdfEnPanne = 0;
  reglages.majStable = undefined;
  reglages.majTest = undefined;
  reglages.majEnPanne = false;
  fichiersGardes.length = 0;
}

module.exports = {
  demarrer, arreter, remettreAZero, calme, avancer, JOUR,
  stripe, stripeReel, boite, notifications, erreurs, secretsLus, journal, voixFaites, fichiersEffaces, fichiersGardes, contenus, reglages, sendcloud,
  fonctions, db, FieldValue, Timestamp, lire, compte, appeler, tache, enFonction, requete, compteur,
};
