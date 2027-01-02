// Lien de connexion de l'appli famille envoyé par Papote (Tanguy 20/11 : l'e-mail anglais de Firebase, « Hello, We
// received a request to sign in to Papote… », était « moche et pas travaillé »). L'appli appelle lienConnexion au lieu
// de sendSignInLinkToEmail : le serveur fabrique le lien (admin.auth().generateSignInWithEmailLink, mêmes réglages que
// l'appli avant) et l'envoie avec nos e-mails (mail.lienConnexion, envoyé comme tout e-mail urgent par mail.envoyer).
//
//   lienConnexion  onCall { email, retour } -> { ok: true }
//                  retour : l'adresse de l'appli où revenir (« https://app.mapapote.fr/?lien=1 ») ; le serveur y
//                  ajoute « adresse= » : l'appli connecte sans redemander l'adresse (03/12)
//
// N'importe qui peut l'appeler, sans compte et pour n'importe quelle adresse : garde-fous contre les abus (vider le
// quota d'e-mails, inonder une boîte de réception) :
//   - 3 envois par heure pour une même adresse e-mail ;
//   - 10 envois par heure depuis une même adresse internet ;
//   - 300 envois par heure pour tout Papote (60 avant le 21/12, du temps du quota Brevo : bloquait les connexions
//     un jour d'affluence vers quelques centaines de familles) ;
//   - 1 000 envois par jour (jour de Paris) pour tout Papote (100 avant le 21/12) : quelqu'un qui tourne sous les
//     limites par heure coûte au plus 1 000 e-mails par jour (≈ 1,80 $ chez Postmark) (audit du 26/11, Tanguy 27/11).
//     Au-delà du plafond du jour, ou dès que la réserve des e-mails urgents est entamée (quota-courriels.js),
//     rien ne part de Papote : la réponse porte « repli: true » et l'appli demande alors le lien à Firebase
//     (e-mail de Google, en français, moins soigné mais qui ne coûte rien à notre quota). Personne n'est bloqué.
// Au-delà des limites par heure : « resource-exhausted », rien ne part. Compteurs dans limites/connexion-… (adresse e-mail et adresse
// internet hachées, comme limites/attente-ip-…), avec les heures des envois de la dernière heure et expireLe.
// La réponse est la même qu'un compte existe ou non : rien n'apprend qui est inscrit.
// L'adresse de retour doit être sur l'appli (app.mapapote.fr, papote-famille.web.app ; localhost avec les
// émulateurs seulement) : personne ne fait partir de Papote un e-mail qui mène ailleurs.

const crypto = require('node:crypto');
const { HttpsError } = require('firebase-functions/v2/https');
const { Timestamp } = require('firebase-admin/firestore');
const sessions = require('./sessions');
const { estAdresseDemo, UID: UID_DEMO, assurerEntree } = require('./compte-demo');

const LIMITES_CONNEXION = { parAdresse: 3, parIp: 10, total: 300, parJour: 1000 };
const demoFermee = () => new HttpsError('failed-precondition', 'Cette démonstration est fermée. Écrivez-nous à contact@mapapote.fr.', { raison: 'demo' });
const HEURE_MS = 60 * 60 * 1000;
const DOMAINES = ['app.mapapote.fr', 'papote-famille.web.app'];

const MESSAGE_LIMITE = 'Trop de demandes de lien en peu de temps. Attendez une heure, puis réessayez. Pensez à regarder dans les courriers indésirables : le lien y est peut-être déjà.';

const minuscules = (t) => String(t || '').trim().toLowerCase();
// Même règle que les autres fonctions (index.js, emailValide) : adresse en minuscules, sinon null.
function adresseValide(e) {
  if (typeof e !== 'string') return null;
  const t = e.trim().toLowerCase();
  return t.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(t) ? t : null;
}

// Émulateurs (banc d'essai de l'appli, parcours) : jamais en ligne.
const enEmulateur = () => process.env.FUNCTIONS_EMULATOR === 'true' || Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST);

// L'adresse de retour, si elle mène bien à l'appli (https sur nos domaines ; http://localhost avec les émulateurs).
function retourPermis(retour, emulateur = enEmulateur()) {
  if (typeof retour !== 'string' || retour.length > 300) return null;
  let u;
  try { u = new URL(retour); } catch (e) { return null; }
  if (u.username || u.password) return null;
  const local = ['localhost', '127.0.0.1'].includes(u.hostname);
  if (local) return emulateur && ['http:', 'https:'].includes(u.protocol) ? u.href : null;
  return u.protocol === 'https:' && !u.port && DOMAINES.includes(u.hostname) ? u.href : null;
}

// Mêmes réglages que l'appli avant (web/js/compte.js) : retour dans l'appli, qui finit la connexion elle-même.
const reglagesLien = (retour) => ({ url: retour, handleCodeInApp: true });

// Le lien fabriqué par Firebase pointe sur papote-famille.firebaseapp.com (« __/auth/action ») avec lang=en. Outlook
// a classé le lien de connexion en indésirables le 07/12 (SCL 5) : un mail « connectez-vous » dont le lien part sur un
// autre domaine que l'expéditeur, et un domaine firebaseapp.com très utilisé par les hameçonneurs. La même page
// existe sur app.mapapote.fr (Firebase Hosting du même projet sert « /__/auth/ » sur chaque domaine) : on y passe,
// en français. Un lien d'une autre forme est rendu tel quel.
const DOMAINE_FIREBASE = 'papote-famille.firebaseapp.com';
function lienSurNotreDomaine(lien) {
  let u;
  try { u = new URL(lien); } catch (e) { return lien; }
  if (u.hostname !== DOMAINE_FIREBASE || u.pathname !== '/__/auth/action') return lien;
  u.hostname = 'app.mapapote.fr';
  u.searchParams.set('lang', 'fr');
  return u.href;
}

// L'adresse voyage dans l'adresse de retour (« adresse= », Tanguy 03/12) : celui qui touche le lien est connecté tout
// de suite, même sur un autre téléphone ou un autre navigateur, sans « Confirmez votre adresse ». C'est le serveur
// qui l'écrit (l'adresse vérifiée, celle à qui l'e-mail part), quoi qu'ait mis l'appli. Rien de plus n'est donné :
// qui tient l'e-mail connaît déjà l'adresse, et le lien reste à usage unique et de courte durée (code de Firebase).
function retourAvecAdresse(retour, email) {
  const u = new URL(retour);
  u.searchParams.set('adresse', email);
  return u.href;
}

// Compte déjà là à une adresse jamais vérifiée, avant que sa vraie personne entre : mot de passe remplacé, autres façons
// d'entrer détachées, connexions fermées (menageDesEntrees). Personne n'y est encore entré avec cette boîte : rien à perdre.
async function menageNonVerifie({ db, auth }, compte, plus = {}) {
  await auth.updateUser(compte.uid, { ...menageDesEntrees(compte), ...plus });
  await auth.revokeRefreshTokens(compte.uid);
  await sessions.oublierTelephones(db, compte.uid);
}
// Avant d'envoyer un lien : Firebase fait une partie de ce ménage quand le lien est touché, pas forcément tout.
// Jamais pour une tablette : son compte n'est pas vérifié non plus (Firebase.java), et son mot de passe est le sien.
const DOMAINE_TABLETTES = '@tablettes.papote-famille.web.app';
async function preparerCompte({ db, auth }, email) {
  if (minuscules(email).endsWith(DOMAINE_TABLETTES)) return;
  let compte;
  try { compte = await auth.getUserByEmail(email); } catch (e) {
    if (e.code === 'auth/user-not-found') return;
    throw e;
  }
  if (!compte.emailVerified) await menageNonVerifie({ db, auth }, compte);
}

// Un lien de connexion envoyé par Papote : l'empreinte de son code est gardée, pour reconnaître qui l'a vraiment reçu
// (boiteProuvee, plus bas). L'e-mail part quand même si elle ne peut pas être notée.
const GARDE_LIEN_MS = 3 * 24 * HEURE_MS;
const refLien = (db, code) => db.doc(`limites/lien-${hacher(`lien:${code}`)}`);
async function lienEnvoye({ db, auth, logger = console }, email, url) {
  await preparerCompte({ db, auth }, email);
  const lien = await auth.generateSignInWithEmailLink(email, reglagesLien(url));
  try {
    const code = new URL(lien).searchParams.get('oobCode');
    await refLien(db, code).set({ email: hacher(`lien:${minuscules(email)}`), expireLe: Timestamp.fromMillis(Date.now() + GARDE_LIEN_MS) });
  } catch (e) {
    logger.warn('Lien de connexion : empreinte non gardée', e.message);
  }
  return lienSurNotreDomaine(lien);
}

const hacher = (texte) => crypto.createHash('sha256').update(String(texte)).digest('hex').slice(0, 32);

// Les heures d'envoi de la dernière heure (pur) : null si la limite est atteinte, sinon la liste avec l'envoi de plus.
function compterEnvoi(essais, limite, maintenant = Date.now()) {
  const recents = (Array.isArray(essais) ? essais : []).filter((t) => typeof t === 'number' && t > maintenant - HEURE_MS);
  return recents.length >= limite ? null : [...recents, maintenant];
}

// Les trois compteurs d'un coup (une transaction : 3 lectures, 3 écritures). true si l'envoi est permis.
async function envoiPermis(db, { email, ip }, maintenant = Date.now()) {
  const refs = [
    [db.doc(`limites/connexion-mail-${hacher(`connexion:${email}`)}`), LIMITES_CONNEXION.parAdresse],
    [db.doc(`limites/connexion-ip-${hacher(`connexion:${ip || '?'}`)}`), LIMITES_CONNEXION.parIp],
    [db.doc('limites/connexion-total'), LIMITES_CONNEXION.total],
  ];
  return db.runTransaction(async (tx) => {
    const snaps = await tx.getAll(...refs.map(([r]) => r));
    const suites = snaps.map((s, i) => compterEnvoi(s.exists ? s.get('essais') : null, refs[i][1], maintenant));
    if (suites.some((x) => x === null)) return false;
    refs.forEach(([r], i) => tx.set(r, { essais: suites[i], expireLe: Timestamp.fromMillis(maintenant + HEURE_MS) }));
    return true;
  });
}

// Plafond du jour (une transaction, un document par jour de Paris) : true si cet envoi peut encore partir de Papote.
const jourParis = (ms) => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
async function sousPlafondDuJour(db, maintenant = Date.now()) {
  const ref = db.doc(`limites/connexion-jour-${jourParis(maintenant)}`);
  return db.runTransaction(async (tx) => {
    const snap = (await tx.getAll(ref))[0];
    const n = (snap.exists && snap.get('n')) || 0;
    if (n >= LIMITES_CONNEXION.parJour) return false;
    tx.set(ref, { n: n + 1, expireLe: Timestamp.fromMillis(maintenant + 48 * HEURE_MS) });
    return true;
  });
}

// Adresse internet de l'appelant : le DERNIER élément de X-Forwarded-For, ajouté par Google (stock.js, adresseVisiteur).
function adresseAppelant(rawRequest) {
  return rawRequest ? require('./stock').adresseVisiteur({ headers: rawRequest.headers, ip: rawRequest.ip }) : '';
}

// La fonction, avec ce dont elle a besoin (index.js : la base, admin.auth(), envoyerMail, logger ; les essais : des faux).
// reserveEntamee (facultatif) : () => true quand les e-mails « de confort » ne partent plus (quota-courriels.js).
function creer({ db, auth, envoyerMail, mail, logger, reserveEntamee = async () => false }) {
  return async (request) => {
    const d = request.data || {};
    const email = adresseValide(d.email);
    if (!email) throw new HttpsError('invalid-argument', 'Adresse e-mail invalide.');
    const retour = retourPermis(d.retour);
    if (!retour) throw new HttpsError('invalid-argument', 'Adresse de retour refusée.');
    // Compte de démonstration des examinateurs d'Apple et de Google (compte-demo.js) : rien ne part (l'adresse n'a pas de
    // boîte), l'appli montre où taper le code fixe. Avant les limites : trois examens dans l'heure ne se bloquent pas.
    // Une adresse d'une autre forme n'est même pas lue : rien ne change pour les vraies familles.
    if (estAdresseDemo(email)) {
      const demo = await db.doc('reglages/compte-demo').get();
      if (demo.exists && demo.get('email') === email) return { ok: true, code: true };
      // Fermée, ou adresse remplacée : le dire, au lieu d'annoncer un e-mail qui ne peut pas arriver.
      throw demoFermee();
    }
    if (!(await envoiPermis(db, { email, ip: adresseAppelant(request.rawRequest) }))) {
      logger.warn('Lien de connexion : limite atteinte');
      throw new HttpsError('resource-exhausted', MESSAGE_LIMITE);
    }
    // Plafond du jour atteint, ou réserve des urgents entamée : l'appli demandera le lien à Firebase (repli).
    let repli = false;
    try {
      repli = !(await sousPlafondDuJour(db)) || await reserveEntamee();
    } catch (e) {
      logger.warn('Lien de connexion : plafond du jour illisible, envoi par Papote', e.message);
    }
    if (repli) {
      logger.warn('Lien de connexion : plafond du jour atteint, repli sur l\'e-mail de Firebase');
      if (d.code !== true) await preparerCompte({ db, auth }, email).catch((e) => logger.warn('Lien de connexion : compte non préparé', e.message));
      return { ok: true, repli: true };
    }
    // Appli installée sur l'écran d'accueil d'un iPhone (« code: true ») : un lien touché dans l'e-mail s'ouvre dans le
    // navigateur, jamais dans l'appli installée, et les deux ne partagent pas la connexion (règle d'Apple). L'e-mail
    // porte donc un code à 6 chiffres, à taper dans l'appli (Tanguy, 03/12 : « rien compris au truc de copier le lien »).
    if (d.code === true && auth.createCustomToken) {
      const code = nouveauCode();
      await db.doc(`limites/code-connexion-${hacher(`code:${email}`)}`).set({
        h: empreinte(email, code), essais: 0, expireLe: Timestamp.fromMillis(Date.now() + CODE_MS),
      });
      try {
        await envoyerMail(email, mail.codeConnexion({ code }));
      } catch (e) {
        logger.error('Code de connexion : e-mail non parti', e);
        throw new HttpsError('unavailable', 'L\'e-mail n\'a pas pu partir. Réessayez dans un instant.');
      }
      return { ok: true, code: true };
    }
    let lien;
    try {
      lien = await lienEnvoye({ db, auth, logger }, email, retourAvecAdresse(retour, email));
    } catch (e) {
      logger.error('Lien de connexion : fabrication impossible', e);
      throw new HttpsError('unavailable', 'Le lien n\'a pas pu être préparé. Réessayez dans un instant.');
    }
    try {
      await envoyerMail(email, mail.lienConnexion({ email, lien }));
    } catch (e) {
      logger.error('Lien de connexion : e-mail non parti', e);
      throw new HttpsError('unavailable', 'L\'e-mail n\'a pas pu partir. Réessayez dans un instant.');
    }
    return { ok: true };
  };
}

// ---------- Code à 6 chiffres (appli installée sur iPhone) ----------
// Le code vaut 15 minutes, une seule fois, 5 essais au plus ; au-delà il est détruit et il faut en redemander un (3 par
// heure et par adresse, comme les liens) : au pire 15 essais par heure sur un million de codes. Seule son empreinte est
// gardée. 20 vérifications par heure depuis une même adresse internet. Le bon code prouve que la personne lit cette boîte
// e-mail, comme le lien : le compte de cette adresse est retrouvé (ou créé, adresse vérifiée) et l'appli reçoit un
// jeton de connexion, comme l'écran d'appel de l'app Android (appels.js).
const CODE_MS = 15 * 60 * 1000;
const ESSAIS_CODE = 5;
const VERIFS_PAR_IP = 20;
const nouveauCode = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
const empreinte = (email, code) => crypto.createHash('sha256').update(`code-connexion:${email}:${code}`).digest('hex');
const MESSAGE_CODE_FINI = 'Ce code ne marche plus. Touchez « Recevoir un nouveau code ».';
const MESSAGE_CODE_FAUX = 'Ce n\'est pas le bon code. Vérifiez les 6 chiffres.';

function creerParCode({ db, auth, logger }) {
  return async (request) => {
    const d = request.data || {};
    const email = adresseValide(d.email);
    const code = String(d.code == null ? '' : d.code).replace(/\D/g, '');
    if (!email) throw new HttpsError('invalid-argument', 'Adresse e-mail invalide.');
    if (code.length !== 6) throw new HttpsError('invalid-argument', MESSAGE_CODE_FAUX);
    const maintenant = Date.now();
    const refIp = db.doc(`limites/code-ip-${hacher(`code:${adresseAppelant(request.rawRequest) || '?'}`)}`);
    const ref = db.doc(`limites/code-connexion-${hacher(`code:${email}`)}`);
    // Compte de démonstration des examinateurs (compte-demo.js) : un code fixe, pour une seule adresse. Fermé (cas normal)
    // ou adresse d'une autre forme : rien ne change. Même limite d'essais par adresse internet que les vrais codes.
    const refDemo = estAdresseDemo(email) ? db.doc('reglages/compte-demo') : null;
    const verdict = await db.runTransaction(async (tx) => {
      const [ip, snap, demo] = await tx.getAll(refIp, ref, ...(refDemo ? [refDemo] : []));
      const suite = compterEnvoi(ip.exists ? ip.get('essais') : null, VERIFS_PAR_IP, maintenant);
      if (!suite) return 'trop';
      const compter = () => tx.set(refIp, { essais: suite, expireLe: Timestamp.fromMillis(maintenant + HEURE_MS) });
      if (demo && demo.exists && demo.get('email') === email && typeof demo.get('h') === 'string') {
        const a = Buffer.from(demo.get('h'), 'hex');
        const r = Buffer.from(empreinte(email, code), 'hex');
        // Le bon code fixe ne compte pas : les examinateurs d'un magasin sortent par la même adresse internet et entrent
        // autant de fois qu'ils veulent. Un code faux compte, comme pour tout le monde.
        if (a.length === r.length && crypto.timingSafeEqual(a, r)) return 'demo';
        compter();
        return 'faux';
      }
      compter();
      if (refDemo) return 'ferme';
      if (!snap.exists) return 'fini';
      const expire = snap.get('expireLe');
      if (!expire || expire.toMillis() <= maintenant || (snap.get('essais') || 0) >= ESSAIS_CODE) { tx.delete(ref); return 'fini'; }
      const attendu = Buffer.from(String(snap.get('h') || ''), 'hex');
      const recu = Buffer.from(empreinte(email, code), 'hex');
      if (attendu.length !== recu.length || !crypto.timingSafeEqual(attendu, recu)) {
        // Dernier essai raté : le code est détruit.
        if ((snap.get('essais') || 0) + 1 >= ESSAIS_CODE) { tx.delete(ref); return 'fini'; }
        tx.update(ref, { essais: (snap.get('essais') || 0) + 1 });
        return 'faux';
      }
      tx.delete(ref); // une seule fois
      return 'bon';
    });
    if (verdict === 'trop') {
      logger.warn('Code de connexion : trop de vérifications depuis une même adresse internet');
      throw new HttpsError('resource-exhausted', 'Trop d\'essais en peu de temps. Attendez une heure, puis réessayez.');
    }
    if (verdict === 'ferme') throw demoFermee();
    if (verdict === 'fini') throw new HttpsError('not-found', MESSAGE_CODE_FINI);
    if (verdict === 'faux') throw new HttpsError('permission-denied', MESSAGE_CODE_FAUX);
    // Le code fixe ne rend que le compte de démonstration, jamais celui qui porterait cette adresse.
    if (verdict === 'demo') {
      try {
        await assurerEntree({ db, auth, email, logger });
        return { jeton: await auth.createCustomToken(UID_DEMO) };
      } catch (e) {
        logger.error('Compte de démonstration : jeton impossible', e);
        throw new HttpsError('unavailable', 'La connexion n\'a pas pu se faire. Réessayez dans un instant.');
      }
    }
    try {
      let compte;
      try {
        compte = await auth.getUserByEmail(email);
        // Compte déjà là mais à l'adresse jamais vérifiée : ni Papote ni Google n'en créent (lien, Google et code
        // vérifient toujours). C'est donc quelqu'un d'autre qui l'a ouvert d'avance avec un mot de passe à lui, en
        // attendant que la vraie personne arrive. Avant de la laisser entrer, ce mot de passe est remplacé par un
        // autre que personne ne connaît et les connexions déjà ouvertes sur ce compte sont fermées : sinon l'autre
        // entrerait derrière elle, dans sa famille (passe sécurité du 04/12). Tout ce qui permet d'entrer est
        // repris, pas seulement le mot de passe (01/01).
        if (!compte.emailVerified) {
          await menageNonVerifie({ db, auth }, compte, { emailVerified: true });
          await attendre(ATTENTE_REVOCATION_MS);
        }
        // Compte ouvert par le billet de la page « Merci » (creerParBillet) : le code prouve enfin la boîte e-mail.
        if (await boiteProuveePour(auth, compte, db)) await attendre(ATTENTE_REVOCATION_MS);
      } catch (e) {
        if (e.code !== 'auth/user-not-found') throw e;
        compte = await auth.createUser({ email, emailVerified: true });
      }
      return { jeton: await auth.createCustomToken(compte.uid) };
    } catch (e) {
      logger.error('Code de connexion : jeton impossible', e);
      throw new HttpsError('unavailable', 'La connexion n\'a pas pu se faire. Réessayez dans un instant.');
    }
  };
}

// ---------- Billet de la page « Merci » (Tanguy, 09/12 : « il vient de payer, pas besoin de vérifier le mail ») ----------
// Celui qui vient de payer est connecté tout seul en touchant « Ouvrir l'appli Papote » sur la page « Merci ».
// La page reçoit un billet avec le récapitulatif (codeCommande, qui exige l'identifiant du paiement Stripe, connu du
// seul navigateur qui a payé) ; l'appli l'échange ici contre une connexion. Garde-fous :
//   - billet à usage unique, 30 minutes, donné seulement dans l'heure qui suit le paiement, une seule connexion par
//     commande (commande.billetServiLe) ; un seul billet vivant par commande (le dernier donné) ;
//   - JAMAIS pour une adresse qui a déjà un compte : une faute de frappe (ou l'adresse d'un autre, mise exprès)
//     ouvrirait les familles de quelqu'un d'autre. L'appli montre alors la connexion, l'adresse déjà remplie ;
//   - le paiement ne prouve pas la boîte e-mail. Le compte créé porte donc la marque « billet » (custom claim) : tant
//     qu'elle est là, il n'entre que dans la famille de sa commande, notée à côté (« billetFid » ; firestore.rules,
//     invitationValable). Dès que
//     la boîte est vraiment prouvée (lien d'un e-mail, Google, code à 6 chiffres : creerBoiteProuvee, creerParCode), la
//     marque tombe et toutes les connexions d'avant sont fermées : quelqu'un qui aurait commandé avec l'adresse d'un
//     autre pour l'attendre dans son compte est mis dehors à ce moment-là.
const BILLET_MS = 30 * 60 * 1000;
const BILLET_APRES_PAIEMENT_MS = 60 * 60 * 1000;
// revokeRefreshTokens date à la seconde : la connexion rendue juste après doit être datée de la seconde suivante.
const ATTENTE_REVOCATION_MS = 1100;
const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));
const empreinteBillet = (secret) => crypto.createHash('sha256').update(`billet-merci:${secret}`).digest('hex');
const refBillet = (db, commandeId) => db.doc(`limites/billet-${hacher(`billet:${commandeId}`)}`);

// Le billet peut-il être donné (pur, testé) ? commande : sa fiche ; payeLe : date du paiement Stripe (ms).
function billetPermis({ commande, payeLe, maintenant = Date.now() }) {
  if (!commande || !commande.famillePreparee || !commande.fid || commande.billetServiLe) return false;
  if (!adresseValide(commande.email) || commande.expedition === 'annulee') return false;
  return typeof payeLe === 'number' && payeLe <= maintenant + 5 * 60 * 1000 && maintenant - payeLe < BILLET_APRES_PAIEMENT_MS;
}

// Donne un billet pour cette commande (codeCommande) : le texte du billet, ou null (pas permis, compte déjà là).
async function donnerBillet({ db, auth, logger }, { commandeId, commande, payeLe, maintenant = Date.now() }) {
  try {
    if (!billetPermis({ commande, payeLe, maintenant })) return null;
    const email = adresseValide(commande.email);
    try { await auth.getUserByEmail(email); return null; } catch (e) { if (e.code !== 'auth/user-not-found') throw e; }
    const secret = crypto.randomBytes(32).toString('base64url');
    const ref = refBillet(db, commandeId);
    await ref.set({ h: empreinteBillet(secret), commande: commandeId, email, expireLe: Timestamp.fromMillis(maintenant + BILLET_MS) });
    return `${ref.id.slice('billet-'.length)}.${secret}`;
  } catch (e) {
    logger.warn('Billet de la page Merci : non donné', e.message);
    return null;
  }
}

// connexionParBillet  onCall { billet } -> { jeton } ou { ok: false } (billet fini, compte déjà là : l'appli montre la
// connexion habituelle, l'adresse déjà remplie par le lien). Jamais d'erreur à lire pour le client.
function creerParBillet({ db, auth, logger }) {
  return async (request) => {
    const m = /^([a-f0-9]{32})\.([A-Za-z0-9_-]{40,50})$/.exec(String((request.data || {}).billet || ''));
    if (!m) return { ok: false };
    const maintenant = Date.now();
    const refIp = db.doc(`limites/code-ip-${hacher(`code:${adresseAppelant(request.rawRequest) || '?'}`)}`);
    const ref = db.doc(`limites/billet-${m[1]}`);
    const billet = await db.runTransaction(async (tx) => {
      const [ip, snap] = await tx.getAll(refIp, ref);
      // Toutes les lectures avant la première écriture (règle des transactions).
      const refCommande = snap.exists && snap.get('commande') ? db.doc(`commandes/${snap.get('commande')}`) : null;
      const commande = refCommande ? (await tx.getAll(refCommande))[0] : null;
      const suite = compterEnvoi(ip.exists ? ip.get('essais') : null, VERIFS_PAR_IP, maintenant);
      if (!suite) return null;
      tx.set(refIp, { essais: suite, expireLe: Timestamp.fromMillis(maintenant + HEURE_MS) });
      if (!snap.exists) return null;
      const attendu = Buffer.from(String(snap.get('h') || ''), 'hex');
      const recu = Buffer.from(empreinteBillet(m[2]), 'hex');
      if (attendu.length !== recu.length || !crypto.timingSafeEqual(attendu, recu)) return null;
      tx.delete(ref); // une seule fois, bon ou trop vieux
      const expire = snap.get('expireLe');
      if (!expire || expire.toMillis() <= maintenant) return null;
      if (!commande || !commande.exists || commande.get('billetServiLe') || adresseValide(commande.get('email')) !== snap.get('email')) return null;
      tx.update(refCommande, { billetServiLe: Timestamp.fromMillis(maintenant) });
      return { email: snap.get('email'), fid: commande.get('fid') || '' };
    });
    if (!billet) return { ok: false };
    try {
      // Compte apparu entre-temps (lien demandé à côté) : pas de connexion par billet.
      try { await auth.getUserByEmail(billet.email); return { ok: false }; } catch (e) { if (e.code !== 'auth/user-not-found') throw e; }
      const compte = await auth.createUser({ email: billet.email, emailVerified: true });
      await auth.setCustomUserClaims(compte.uid, { billet: true, billetFid: billet.fid });
      return { jeton: await auth.createCustomToken(compte.uid) };
    } catch (e) {
      logger.error('Billet de la page Merci : connexion impossible', e);
      return { ok: false };
    }
  };
}

// Ce qu'un autre a pu poser sur ce compte avant la vraie personne : un mot de passe, un compte Google à une autre adresse,
// un téléphone. Le mot de passe est remplacé par un autre que personne ne connaît, le reste est détaché.
function menageDesEntrees(compte) {
  const email = minuscules(compte.email);
  const aRetirer = (compte.providerData || [])
    .filter((p) => p.providerId !== 'password' && !(p.providerId === 'google.com' && minuscules(p.email) === email))
    .map((p) => p.providerId);
  return { password: crypto.randomBytes(32).toString('base64url'), ...(aRetirer.length ? { providersToUnlink: aRetirer } : {}) };
}

// Le compte Google de ce compte a-t-il la même adresse que lui ? (Un compte Google d'une autre adresse peut y être relié.)
const googleDeLAdresse = (compte) => !!(compte && compte.email) && (compte.providerData || [])
  .some((p) => p.providerId === 'google.com' && minuscules(p.email) === minuscules(compte.email));

// La boîte e-mail de ce compte vient d'être prouvée : la marque « billet » tombe (les autres marques restent), les autres
// façons d'entrer sont retirées et les connexions d'avant sont fermées, avec les téléphones Android enregistrés sous elles
// (sessions.js). La marque en dernier : coupé au milieu, le geste se refait en entier. → true si le compte la portait.
async function boiteProuveePour(auth, compte, db = null) {
  const marques = (compte && compte.customClaims) || {};
  if (marques.billet !== true) return false;
  const reste = { ...marques };
  delete reste.billet;
  delete reste.billetFid;
  await auth.updateUser(compte.uid, menageDesEntrees(compte));
  await auth.revokeRefreshTokens(compte.uid);
  if (db) await sessions.oublierTelephones(db, compte.uid);
  await auth.setCustomUserClaims(compte.uid, Object.keys(reste).length ? reste : null);
  return true;
}

// boiteProuvee  onCall { code } -> { jeton } ou { ok: false }. L'appli l'appelle quand un compte marqué « billet » vient
// d'entrer par un lien d'e-mail ou par Google. Elle reçoit une connexion neuve, les autres tombent. La preuve :
//   - Google : le compte Google relié a la même adresse que ce compte ;
//   - lien : le code (oobCode) d'un lien que Papote a envoyé à cette adresse. Firebase dit « password » pour un lien comme
//     pour un mot de passe, et celui qui est entré par le billet peut en poser un : ce mot seul ne prouve rien.
// Lien envoyé par Firebase (repli) ou ancienne appli : la marque reste, le compte n'ouvre que la famille de sa commande.
function creerBoiteProuvee({ db, auth, logger }) {
  return async (request) => {
    const t = request.auth && request.auth.token;
    const par = t && t.firebase && t.firebase.sign_in_provider;
    if (!t || !t.email || !t.email_verified || !['password', 'google.com'].includes(par)) return { ok: false };
    try {
      const compte = await auth.getUser(request.auth.uid);
      if (((compte && compte.customClaims) || {}).billet !== true) return { ok: false };
      let ref = null;
      if (par === 'password') {
        const { code } = request.data || {};
        if (typeof code !== 'string' || !code || code.length > 300) return { ok: false };
        ref = refLien(db, code);
        const lien = await ref.get();
        if (!lien.exists || lien.get('email') !== hacher(`lien:${minuscules(compte.email)}`) || lien.get('expireLe').toMillis() <= Date.now()) return { ok: false };
      } else if (!googleDeLAdresse(compte)) return { ok: false };
      await boiteProuveePour(auth, compte, db);
      if (ref) await ref.delete().catch((e) => logger.warn('Lien de connexion : empreinte non effacée', e.message));
      await attendre(ATTENTE_REVOCATION_MS);
      return { jeton: await auth.createCustomToken(request.auth.uid) };
    } catch (e) {
      logger.error('Boîte prouvée : connexion neuve impossible', e);
      throw new HttpsError('unavailable', 'La connexion n\'a pas pu se faire. Réessayez dans un instant.');
    }
  };
}

module.exports = {
  billetPermis, donnerBillet, creerParBillet, creerBoiteProuvee, boiteProuveePour, googleDeLAdresse, menageDesEntrees, lienEnvoye, empreinteBillet, BILLET_MS, BILLET_APRES_PAIEMENT_MS,
  creerParCode, nouveauCode, empreinte, CODE_MS, ESSAIS_CODE, VERIFS_PAR_IP, MESSAGE_CODE_FINI, MESSAGE_CODE_FAUX,
  creer, sousPlafondDuJour, adresseValide, enEmulateur, retourPermis, reglagesLien, lienSurNotreDomaine, retourAvecAdresse, compterEnvoi, envoiPermis, adresseAppelant, LIMITES_CONNEXION, MESSAGE_LIMITE, DOMAINES,
};
