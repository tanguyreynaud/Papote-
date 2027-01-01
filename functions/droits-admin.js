// Personnes de l'admin et leurs droits (21/12, Tanguy : « une personne pour les colis, une pour le stock, une pour la
// compta », « un rôle responsable qui est diffusable à d'autres personnes »).
//
// Badges posés sur le compte Google de chaque personne (custom claims) :
//   - propriétaire (Tanguy) : { admin: true } sans « espaces » : tout, ne peut être ni retiré ni changé ici ;
//   - personne ajoutée : { admin: true, espaces: ['exploitation' | 'stock' | 'compta', …], responsable: bool }.
//     « responsable » : les trois espaces, les Réglages et l'ajout ou le retrait des personnes.
// La fiche de chaque personne ajoutée est dans adminPersonnes/{adresse en minuscules} (écrite par le serveur seul).
// Une personne ajoutée reçoit ses badges à sa première connexion à l'admin par Google (adminActiver), jamais avant :
// un compte déjà ouvert à son adresse ne prouve pas que c'est elle.
//
// Les droits sont vérifiés ici, sur le serveur, à chaque appel : cacher un bouton dans la page ne suffit pas.

'use strict';

const ESPACES = ['exploitation', 'stock', 'compta'];
const NOMS_ESPACES = { exploitation: 'Clients', stock: 'Stocks et envois', compta: 'Comptabilité' };
const MESSAGE_REFUS = 'Votre accès à l\'admin ne comprend pas cette partie. Demandez au responsable de l\'ajouter.';

// Ce que chaque fonction de l'admin demande : la liste des espaces qui y donnent accès (un seul suffit),
// 'tous' (toute personne de l'admin) ou 'responsable'. Une fonction absente d'ici est fermée aux personnes ajoutées
// (seul le propriétaire passe) : une nouvelle fonction oubliée ne s'ouvre jamais à tout le monde par accident.
const E = 'exploitation';
const S = 'stock';
const C = 'compta';
const FONCTIONS = {
  // Lectures communes : l'accueil, les chiffres du mois, l'historique, l'aide, une erreur d'e-mail notée « Réglé ».
  gestionDonnees: 'tous',
  gestionStripe: 'tous',
  gestionHistorique: 'tous',
  gestionMailErreurRegle: 'tous',
  gestionNotifAdmin: 'tous',
  iaAdmin: 'tous',
  // Exploitation : clients, familles, abonnements (résiliation, remboursement, pause), site internet.
  gestionClients: [E],
  gestionConsentement: [E],
  gestionCampagne: [E],
  gestionCourrielTraite: [E],
  gestionRenvoyerCode: [E],
  gestionAnnulerCommande: [E],
  gestionFamilleOfferte: [E],
  gestionChangerPayeur: [E],
  gestionCartePayeur: [E],
  gestionCommandeOfferte: [E],
  gestionSupprimerFamille: [E],
  gestionStatistiques: [E],
  lancementListeAttente: [E],
  gestionListeAttente: [E],
  resilierAbonnement: [E],
  annulerResiliation: [E],
  pauseHospitalisation: [E],
  retracter: [E],
  familleAdmin: [E], // gestes de l'admin sur une famille (fonctions de l'appli faites « par Papote »)
  gestionDeclarations: [E, C],
  gestionEchangesMail: [E],
  gestionCasse: [E, C], // casse d'une tablette rendue : photos, e-mail, prélèvement 14 jours après
  gestionReclamation: [E], // client disparu : lettre recommandée, plainte, demande au tribunal
  // Stock et envois : tablettes, cartes SIM, accessoires, colis, retours.
  gestionStock: [S],
  gestionSim: [S],
  gestionAccessoire: [S],
  gestionEtiquette: [S],
  gestionAnnulerEtiquette: [S],
  gestionReprendreColis: [S, E],
  gestionParcours: [S, E],
  gestionCommande: [S, E],
  gestionCodeRemplacement: [S, E],
  rembourser: [E], // actions d'argent de gestionCommande : un mois, une panne, un paiement contesté
  tabletteEnvoyee: [S],
  tabletteRendue: [S, E],
  etiquetteRetour: [S, E],
  tabletteVolee: [S, E],
  installationQr: [S],
  gestionPoste: [S], // relier un PC d'installation (postes.js) ; la liste et le retrait demandent aussi adminPersonnes
  // Achats : vus depuis Stock et envois et depuis Compta (Tanguy, 21/12).
  gestionDepense: [S, C],
  gestionBanque: [C],
  gestionPiece: [S, C],
  gestionLireFacture: [S, C],
  gestionCourrierMaintenant: [S, C], // aussi depuis « J'ai reçu un colis », commande transférée à l'instant
  // Compta.
  gestionCloturer: [C],
  gestionService: [C], // page Services (crédits, domaine, échéances), fil « alertes de stock et page Services »
  // Réglages de l'admin et personnes : responsables seulement.
  gestionAutomatiser: 'responsable',
  gestionTache: 'responsable', // couper, rallumer, lancer une tâche automatique (interrupteurs.js)
  gestionReglages: 'responsable',
  gestionBudget: 'responsable', // coupe-circuit des dépenses Google : « Relancer », « J'ai vu, ne coupe pas »
  gestionRecapMaintenant: 'responsable',
  gestionAnnonce: 'responsable', // écrit à toutes les familles d'un coup
  adminPersonnes: 'responsable',
  gestionDemo: 'responsable', // compte de démonstration des magasins d'applis (compte-demo.js)
};

const estAdmin = (token) => !!token && token.admin === true;
// Propriétaire : le badge d'origine, sans liste d'espaces.
const estProprietaire = (token) => estAdmin(token) && !Array.isArray(token.espaces);
const estResponsable = (token) => estProprietaire(token) || (estAdmin(token) && token.responsable === true);
function espacesDe(token) {
  if (!estAdmin(token)) return [];
  if (estResponsable(token)) return ESPACES.slice();
  return token.espaces.filter((e) => ESPACES.includes(e));
}

// Vrai si le badge ouvre cette fonction de l'admin.
function peut(token, fonction) {
  if (!estAdmin(token)) return false;
  if (estResponsable(token)) return true;
  const regle = FONCTIONS[fonction];
  if (regle === 'tous') return true;
  if (!Array.isArray(regle)) return false;
  const siens = espacesDe(token);
  return regle.some((e) => siens.includes(e));
}

// Lève l'erreur permission-denied de Firebase (classe passée par l'appelant, pour garder ce fichier testable seul).
function exigerDroit(request, fonction, HttpsError) {
  const token = request && request.auth && request.auth.token;
  if (!estAdmin(token)) throw new HttpsError('permission-denied', 'Réservé à l\'administrateur.');
  // Sans nom de fonction (oubli dans une nouvelle fonction) : fermé aux personnes ajoutées, comme une fonction absente
  // de la table (relecture du 21/12 : avant, un appel sans nom laissait entrer toute personne de l'admin).
  if (!peut(token, fonction)) throw new HttpsError('permission-denied', MESSAGE_REFUS);
}

// Un badge vit encore une heure après un retrait ou un changement de droits (sessions.js) : pour une personne ajoutée, ce
// qui écrit relit sa fiche. Le propriétaire n'en a pas. Lève la même erreur que le badge.
async function exigerFiche(request, fonction, db, HttpsError) {
  const token = request && request.auth && request.auth.token;
  // Badge qui n'ouvre pas cette fonction (un proche qui a aussi un accès aux colis) : la fonction décide elle-même.
  if (!estAdmin(token) || estProprietaire(token) || !peut(token, fonction)) return;
  const email = adresse(token.email);
  const snap = ADRESSE_OK.test(email) ? await db.collection('adminPersonnes').doc(email).get() : null;
  if (!snap || !snap.exists || !peut(badgesDe(snap.data()), fonction)) throw new HttpsError('permission-denied', MESSAGE_REFUS);
}

// ---------- Fiches des personnes ----------

const adresse = (v) => String(v || '').trim().toLowerCase();
// Pas de « / » : l'adresse sert d'identifiant de fiche (adminPersonnes/{adresse}).
const ADRESSE_OK = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/;

// Ce que l'écran envoie, nettoyé : { prenom, nom, email, espaces, responsable }.
function lirePersonne(d) {
  const email = adresse(d && d.email);
  if (!ADRESSE_OK.test(email) || email.length > 200) throw new Error('Adresse e-mail à vérifier.');
  const prenom = String((d && d.prenom) || '').trim().slice(0, 60);
  if (!prenom) throw new Error('Le prénom manque.');
  const nom = String((d && d.nom) || '').trim().slice(0, 60);
  const responsable = d && d.responsable === true;
  const espaces = responsable ? ESPACES.slice() : [...new Set((Array.isArray(d && d.espaces) ? d.espaces : []).filter((e) => ESPACES.includes(e)))];
  if (!espaces.length) throw new Error('Cochez au moins un espace.');
  return { prenom, nom, email, espaces, responsable };
}

// Toujours une liste d'espaces dans le badge d'une personne ajoutée : un badge admin SANS « espaces » est celui du
// propriétaire (tout). Une fiche abîmée (espaces absent) donnerait sinon tous les droits : elle ne donne rien (null).
function badgesDe(p) {
  const responsable = !!p && p.responsable === true;
  const espaces = responsable ? ESPACES.slice() : (Array.isArray(p && p.espaces) ? p.espaces : []).filter((e) => ESPACES.includes(e));
  if (!espaces.length) return null;
  return { admin: true, espaces, responsable };
}

// Libellé du rôle, écrit sous le nom (menu de l'admin, liste des personnes).
function roleDe(token) {
  if (estProprietaire(token)) return 'Propriétaire';
  if (estResponsable(token)) return 'Responsable';
  return espacesDe(token).map((e) => NOMS_ESPACES[e]).join(', ');
}

// Fonction appelable « adminPersonnes » : lister, ajouter, modifier, retirer.
// deps : { db, auth, HttpsError, maintenant? }
function brancherPersonnes({ db, auth, HttpsError, maintenant = () => Date.now() }) {
  const col = () => db().collection('adminPersonnes');
  const appliquer = async (p) => {
    // Déjà entrée dans l'admin : ses nouveaux droits sont posés tout de suite, sa session les relit sous une heure.
    // Sinon, même si un compte existe à cette adresse, ils le seront à sa première connexion par Google (activer).
    const u = await auth().getUserByEmail(p.email).catch(() => null);
    if (!u) return null;
    const actuels = u.customClaims || {};
    if (estProprietaire(actuels)) throw new HttpsError('failed-precondition', 'Ce compte est celui du propriétaire : il garde tous les droits.');
    if (!estAdmin(actuels)) return null;
    const badges = badgesDe(p);
    if (!badges) throw new HttpsError('invalid-argument', 'Cochez au moins un espace.');
    await auth().setCustomUserClaims(u.uid, { ...actuels, ...badges });
    return u.uid;
  };
  return async (request) => {
    exigerDroit(request, 'adminPersonnes', HttpsError);
    await exigerFiche(request, 'adminPersonnes', db(), HttpsError);
    const d = request.data || {};
    const qui = request.auth.token.email || request.auth.uid;
    if (d.action === 'reveil') return { ok: true };
    if (d.action === 'lister') {
      const snap = await col().get();
      return { personnes: snap.docs.map((x) => ({ id: x.id, ...x.data() })).sort((a, b) => (a.prenom || '').localeCompare(b.prenom || '', 'fr')) };
    }
    if (d.action === 'ajouter' || d.action === 'modifier') {
      let p;
      try { p = lirePersonne(d); } catch (e) { throw new HttpsError('invalid-argument', e.message); }
      if (p.email === adresse(request.auth.token.email) && d.action === 'modifier' && !estProprietaire(request.auth.token)) {
        // Un responsable ne retire pas ses propres droits par mégarde (il se fermerait la porte).
        if (!p.responsable) throw new HttpsError('failed-precondition', 'Vous ne pouvez pas retirer vos propres droits de responsable.');
      }
      const ref = col().doc(p.email);
      const avant = await ref.get();
      if (d.action === 'ajouter' && avant.exists) throw new HttpsError('already-exists', 'Cette personne a déjà accès à l\'admin.');
      if (d.action === 'modifier' && !avant.exists) throw new HttpsError('not-found', 'Personne introuvable.');
      const uid = await appliquer(p);
      const fiche = { ...p, ...(uid ? { uid } : {}), modifieLe: maintenant(), modifiePar: qui };
      if (!avant.exists) Object.assign(fiche, { ajouteLe: maintenant(), ajoutePar: qui });
      await ref.set(fiche, { merge: true });
      return { ok: true, active: !!uid };
    }
    if (d.action === 'retirer') {
      const email = adresse(d.email);
      if (email === adresse(request.auth.token.email)) throw new HttpsError('failed-precondition', 'Vous ne pouvez pas vous retirer vous-même.');
      const ref = col().doc(email);
      if (!(await ref.get()).exists) throw new HttpsError('not-found', 'Personne introuvable.');
      const u = await auth().getUserByEmail(email).catch(() => null);
      if (u) {
        if (estProprietaire(u.customClaims || {})) throw new HttpsError('failed-precondition', 'Le propriétaire ne peut pas être retiré.');
        const { admin, espaces, responsable, ...reste } = u.customClaims || {};
        await auth().setCustomUserClaims(u.uid, reste);
        // Sa session ne se renouvelle plus ; d'ici là (une heure au plus), ce qui écrit relit sa fiche (exigerFiche).
        await auth().revokeRefreshTokens(u.uid);
        // Ses téléphones ne reçoivent plus les notifications de l'admin (relecture admin-8, point 5).
        await db().collection('adminPush').doc(u.uid).delete();
      }
      await ref.delete();
      return { ok: true };
    }
    throw new HttpsError('invalid-argument', 'Action inconnue.');
  };
}

// La fermeture des connexions est datée à la seconde : la connexion neuve doit être de la seconde suivante.
const ATTENTE_FERMETURE_MS = 1100;
const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Fonction appelable « adminActiver » : à la connexion d'un compte sans badge, l'admin demande si son adresse
// (vérifiée par Google) a été ajoutée ; si oui, ses badges sont posés. Les autres connexions de ce compte sont fermées
// d'abord : seule la personne qui vient d'entrer par Google garde la sienne, rendue neuve (jeton).
function brancherActiver({ db, auth, HttpsError, maintenant = () => Date.now(), oublierTelephones = require('./sessions').oublierTelephones }) {
  return async (request) => {
    const token = request.auth && request.auth.token;
    if (!token) throw new HttpsError('unauthenticated', 'Connexion nécessaire.');
    if (estAdmin(token)) return { ok: true, deja: true };
    if (token.email_verified !== true || !token.email) return { ok: false };
    if (!token.firebase || token.firebase.sign_in_provider !== 'google.com') return { ok: false };
    const ref = db().collection('adminPersonnes').doc(adresse(token.email));
    const snap = await ref.get();
    if (!snap.exists) return { ok: false };
    const badges = badgesDe(snap.data());
    if (!badges) return { ok: false }; // fiche sans espace valable : aucun droit
    const { uid } = request.auth;
    const compte = await auth().getUser(uid);
    const { billet, billetFid, ...marques } = compte.customClaims || {};
    // Compte ouvert en payant avec cette adresse (connexion.js) : seul le compte Google de la même adresse prouve la boîte,
    // et ce qu'un autre a pu poser dessus (mot de passe, son compte Google) est retiré.
    if (billet === true) {
      const { googleDeLAdresse, menageDesEntrees } = require('./connexion');
      if (!googleDeLAdresse(compte)) return { ok: false };
      await auth().updateUser(uid, menageDesEntrees(compte));
    }
    await auth().revokeRefreshTokens(uid);
    await oublierTelephones(db(), uid);
    await auth().setCustomUserClaims(uid, { ...marques, ...badges });
    await ref.set({ uid, activeLe: maintenant() }, { merge: true });
    await attendre(ATTENTE_FERMETURE_MS);
    return { ok: true, jeton: await auth().createCustomToken(uid) };
  };
}

module.exports = {
  ESPACES, NOMS_ESPACES, FONCTIONS, MESSAGE_REFUS,
  estAdmin, estProprietaire, estResponsable, espacesDe, peut, exigerDroit, exigerFiche, lirePersonne, roleDe, badgesDe,
  brancherPersonnes, brancherActiver,
};
