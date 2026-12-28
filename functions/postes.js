// PC d'installation reliés à Papote (28/12, Tanguy : une personne qui n'a jamais utilisé PowerShell doit pouvoir tout gérer).
// Avant, chaque PC gardait la clé d'administration Firebase, qui ouvre TOUT Papote. Maintenant un PC tire sa propre clé au
// hasard, la garde, et n'en donne que l'empreinte ; une personne de l'admin la relie en touchant « Relier ». Cette clé
// n'ouvre que l'installation d'une tablette : jamais les familles, les photos ni les paiements.
//
//   gestionPoste   depuis l'admin : { action: 'relier', empreinte, nom } ; { action: 'ouvrir', empreinte } -> { passe } ;
//                  { action: 'installations' } -> { installations }, { action: 'oublier-installation', serie } (suivi-installation.js) ;
//                  { action: 'lister' }, { action: 'autoriser', id } et { action: 'retirer', id } pour un responsable
//                  (« À faire » et Réglages › Personnes).
//   posteTablette  depuis le PC, sans compte : { cle, passe, action, serie, modele, neuve, numero, achat } -> { lignes, code, cleTablette? }
//                  action : 'verifier', 'noter', 'etat', 'effacer', 'echec' (stock-installation.js), 'suivi' (suivi-installation.js), 'cle' (nouvelle clé App
//                  Check d'une tablette) ou 'retirer-cle'.
//
// Un responsable autorise chaque nouveau PC (Tanguy, 28/12) : relié par quelqu'un d'autre, il attend et ne peut rien faire,
// ni noter une tablette ni recevoir de clé. Un responsable qui relie un PC l'autorise du même geste.
// La clé dit quel PC c'est ; elle ne suffit pas. Ce qu'on peut faire dépend de la personne connectée à Papote Admin à ce
// moment-là (Tanguy, 28/12), pas de celle qui a relié le PC : « ouvrir » lui donne un laissez-passer de 12 h pour ce PC, le
// suivant remplace le précédent, et ses droits sont relus à chaque appel. La retirer de l'admin coupe tout de suite.
// postes/{empreinte SHA-256} = { nom, creeLe, par (e-mail), qui (nom affiché), uid, attente, autorisePar,
//   passe (empreinte), passeUid, passeFin, vueLe, vuePar } : serveur seulement (aucune règle Firestore ne l'ouvre).
// Une tablette notée chez un client n'est jamais touchée par un PC (ni nouvelle clé, ni clé retirée).
const { HttpsError } = require('firebase-functions/v2/https');
const { Timestamp } = require('firebase-admin/firestore');
const droits = require('./droits-admin');
const { nouvelleCle, cleValide, empreinte } = require('./appcheck');
const { serieValide } = require('./installation-qr');
const { noter } = require('./stock-installation');
const suivi = require('./suivi-installation');

const PASSE_MS = 12 * 3600e3;
const CHEZ_UN_CLIENT = ['envoyee', 'chez-client', 'en-retour'];
const MODES = ['noter', 'etat', 'effacer', 'echec'];
const texte = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');
const ms = (v) => (v && v.toMillis ? v.toMillis() : 0);

const resume = (x) => ({ id: x.id, nom: x.get('nom'), qui: x.get('qui') || x.get('par') });
// Demandes en attente, pour « À faire » (gestionDonnees, responsables seulement).
const enAttente = async (db) => (await db.collection('postes').where('attente', '==', true).get()).docs.map(resume);

// deps : { db, auth, logger, verifierAdmin(request, fonction), prevenir({ titre, texte })?, maintenant? }
function brancher({ db, auth, logger, verifierAdmin, prevenir = async () => {}, maintenant = () => Date.now() }) {
  const postes = () => db().collection('postes');

  async function gestionPoste(request) {
    const d = request.data || {};
    verifierAdmin(request, 'gestionPoste');
    if (d.action === 'relier') {
      if (typeof d.empreinte !== 'string' || !/^[0-9a-f]{64}$/.test(d.empreinte)) throw new HttpsError('invalid-argument', 'Ce PC n\'a pas donné sa clé : rouvrez l\'installation, puis recommencez.');
      const { uid, token } = request.auth;
      const ref = postes().doc(d.empreinte);
      const deja = await ref.get();
      const attente = !droits.estResponsable(token);
      // Redemandé par la même personne : ni une autorisation perdue, ni une deuxième demande.
      if (attente && deja.exists && deja.get('uid') === uid) return { ok: true, attente: deja.get('attente') !== false };
      const nom = texte(d.nom, 40) || 'PC';
      const qui = texte(token.name, 60) || token.email || uid;
      await ref.set({
        nom, creeLe: Timestamp.fromMillis(maintenant()), par: token.email || uid, qui, uid, vueLe: null, attente, autorisePar: attente ? null : token.email || uid,
      });
      logger.info(`PC d'installation ${attente ? 'en attente' : 'relié'} : ${nom}`);
      // La notification est un plus : la demande est de toute façon dans « À faire ».
      if (attente) await prevenir({ titre: 'Nouveau PC à autoriser', texte: `${qui} veut relier « ${nom} » à Papote.` }).catch((e) => logger.warn('Notification PC', e.message));
      return { ok: true, attente };
    }
    if (d.action === 'ouvrir') {
      if (typeof d.empreinte !== 'string' || !/^[0-9a-f]{64}$/.test(d.empreinte)) throw new HttpsError('invalid-argument', 'PC introuvable.');
      const ref = postes().doc(d.empreinte);
      const poste = await ref.get();
      if (!poste.exists || poste.get('attente') !== false) throw new HttpsError('failed-precondition', 'Ce PC n\'est pas encore autorisé.');
      const { uid, token } = request.auth;
      const passe = nouvelleCle();
      await ref.update({ passe: passe.empreinte, passeUid: uid, passeFin: maintenant() + PASSE_MS, vueLe: Timestamp.fromMillis(maintenant()), vuePar: texte(token.name, 60) || token.email || uid });
      return { passe: passe.cle };
    }
    // La page « Stocks et envois » ouverte les relit seule, sans recharger tout l'admin.
    if (d.action === 'installations') return { installations: await suivi.lister(db(), maintenant()) };
    // « Retirer de la liste » : une installation arrêtée qu'on ne reprendra pas. La tablette et le stock ne changent pas.
    if (d.action === 'oublier-installation') {
      const serie = serieValide(d.serie);
      if (!serie) throw new HttpsError('invalid-argument', 'Tablette introuvable.');
      await suivi.oublier(db(), serie);
      return { ok: true };
    }
    // Voir et retirer les PC des autres : responsables seulement, comme la liste des personnes.
    verifierAdmin(request, 'adminPersonnes');
    if (d.action === 'lister') {
      const snap = await postes().get();
      return { postes: snap.docs.map((x) => ({ id: x.id, ...resume(x), creeLe: ms(x.get('creeLe')), vueLe: ms(x.get('vueLe')) || null, vuePar: x.get('vuePar') || null, attente: x.get('attente') !== false }))
        .sort((a, b) => b.creeLe - a.creeLe) };
    }
    if (d.action === 'autoriser') {
      if (typeof d.id !== 'string' || !/^[0-9a-f]{64}$/.test(d.id)) throw new HttpsError('invalid-argument', 'PC introuvable.');
      const ref = postes().doc(d.id);
      if (!(await ref.get()).exists) throw new HttpsError('not-found', 'Cette demande n\'existe plus.');
      await ref.update({ attente: false, autorisePar: request.auth.token.email || request.auth.uid });
      return { ok: true };
    }
    if (d.action === 'retirer') {
      if (typeof d.id !== 'string' || !/^[0-9a-f]{64}$/.test(d.id)) throw new HttpsError('invalid-argument', 'PC introuvable.');
      await postes().doc(d.id).delete();
      return { ok: true };
    }
    throw new HttpsError('invalid-argument', 'Action inconnue.');
  }

  // La personne connectée à Papote Admin sur ce PC en ce moment (laissez-passer donné par « ouvrir ») : ses droits d'aujourd'hui.
  async function personneDe(poste, passe) {
    if (!cleValide(passe) || poste.get('passe') !== empreinte(passe) || !(poste.get('passeFin') > maintenant())) return 'absente';
    const compte = await auth().getUser(poste.get('passeUid')).catch((e) => { if (e.code === 'auth/user-not-found') return null; throw e; });
    return compte && !compte.disabled && droits.peut(compte.customClaims || {}, 'gestionPoste') ? 'ok' : 'sans-droit';
  }

  async function posteTablette(request) {
    const d = request.data || {};
    if (!cleValide(d.cle)) throw new HttpsError('invalid-argument', 'Clé de PC manquante.');
    const poste = await postes().doc(empreinte(d.cle)).get();
    if (!poste.exists) throw new HttpsError('permission-denied', 'Ce PC n\'est pas relié à Papote. Ouvrez « J\'installe une tablette » dans Papote Admin.');
    // Seul « false » écrit par un responsable ouvre : une fiche abîmée attend.
    const attente = poste.get('attente') !== false;
    const personne = attente ? 'absente' : await personneDe(poste, d.passe);
    if (d.action === 'verifier') return { lignes: [], code: 0, attente, personne };
    if (attente) throw new HttpsError('permission-denied', 'Ce PC attend l\'accord d\'un responsable de Papote.');
    if (personne !== 'ok') throw new HttpsError('permission-denied', personne === 'absente' ? 'Ouvrez « J\'installe une tablette » dans Papote Admin, avec votre compte.' : droits.MESSAGE_REFUS);
    const serie = serieValide(d.serie);
    if (!serie) throw new HttpsError('invalid-argument', 'N° de série de la tablette illisible.');
    if (d.action === 'suivi') {
      if (!['en-cours', 'arretee', 'finie'].includes(d.etat)) throw new HttpsError('invalid-argument', 'État inconnu.');
      await suivi.suivre(db(), { serie, modele: d.modele, etat: d.etat, etape: d.etape, essai: d.essai, raisons: d.raisons, pc: poste.get('nom'), qui: poste.get('vuePar') }, maintenant());
      return { lignes: [], code: 0 };
    }
    if (MODES.includes(d.action)) {
      return noter({ db: db(), serie, modele: texte(d.modele, 80), neuve: d.neuve === true, mode: d.action, numero: texte(d.numero, 20), achat: texte(d.achat, 80), essai: d.essai === true });
    }
    if (d.action !== 'cle' && d.action !== 'retirer-cle') throw new HttpsError('invalid-argument', 'Action inconnue.');
    const fiche = (await db().collection('stock').where('serieAndroid', '==', serie).limit(1).get()).docs[0];
    if (fiche && CHEZ_UN_CLIENT.includes(fiche.get('etat'))) {
      throw new HttpsError('failed-precondition', `Tablette ${fiche.get('ref') || ''} chez un client : dites d'abord dans Papote Admin qu'elle est revenue.`);
    }
    const cles = db().collection('clesTablettes');
    if (d.action === 'cle') {
      const c = nouvelleCle();
      await cles.doc(c.empreinte).set({ serie, creeLe: Timestamp.fromMillis(maintenant()), par: `pc ${poste.get('nom')}, ${poste.get('vuePar')}` });
      return { lignes: [], code: 0, cleTablette: c.cle };
    }
    const snap = await cles.where('serie', '==', serie).get();
    await Promise.all(snap.docs.map((x) => x.ref.delete()));
    return { lignes: [`${snap.docs.length} clé(s) retirée(s) pour la tablette ${serie}.`], code: 0 };
  }

  return { gestionPoste, posteTablette };
}

module.exports = { brancher, enAttente };
