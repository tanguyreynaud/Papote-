// PC d'installation reliés à Papote (28/12, Tanguy : une personne qui n'a jamais utilisé PowerShell doit pouvoir tout gérer).
// Avant, chaque PC gardait la clé d'administration Firebase, qui ouvre TOUT Papote. Maintenant un PC tire sa propre clé au
// hasard, la garde, et n'en donne que l'empreinte ; une personne de l'admin la relie en touchant « Relier ». Cette clé
// n'ouvre que l'installation d'une tablette : jamais les familles, les photos ni les paiements.
//
//   gestionPoste   depuis l'admin : { action: 'relier', empreinte, nom } ; { action: 'lister' } et { action: 'retirer', id }
//                  pour un responsable (Réglages › Personnes).
//   posteTablette  depuis le PC, sans compte : { cle, action, serie, modele, neuve, numero, achat } -> { lignes, code, cleTablette? }
//                  action : 'verifier', 'noter', 'etat', 'effacer', 'echec' (stock-installation.js), 'cle' (nouvelle clé App
//                  Check d'une tablette) ou 'retirer-cle'.
//
// postes/{empreinte SHA-256} = { nom, creeLe, par (e-mail), uid, vueLe } : serveur seulement (aucune règle Firestore ne l'ouvre).
// À chaque appel, la personne qui a relié le PC doit encore avoir accès à « Stocks et envois » : la retirer de l'admin coupe
// ses PC tout de suite. Une tablette notée chez un client n'est jamais touchée par un PC (ni nouvelle clé, ni clé retirée).
const { HttpsError } = require('firebase-functions/v2/https');
const { Timestamp } = require('firebase-admin/firestore');
const droits = require('./droits-admin');
const { nouvelleCle, cleValide, empreinte } = require('./appcheck');
const { serieValide } = require('./installation-qr');
const { noter } = require('./stock-installation');

const JOUR_MS = 864e5;
const CHEZ_UN_CLIENT = ['envoyee', 'chez-client', 'en-retour'];
const MODES = ['noter', 'etat', 'effacer', 'echec'];
const texte = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');
const ms = (v) => (v && v.toMillis ? v.toMillis() : 0);

// deps : { db, auth, logger, verifierAdmin(request, fonction), maintenant? }
function brancher({ db, auth, logger, verifierAdmin, maintenant = () => Date.now() }) {
  const postes = () => db().collection('postes');

  async function gestionPoste(request) {
    const d = request.data || {};
    verifierAdmin(request, 'gestionPoste');
    if (d.action === 'relier') {
      if (typeof d.empreinte !== 'string' || !/^[0-9a-f]{64}$/.test(d.empreinte)) throw new HttpsError('invalid-argument', 'Ce PC n\'a pas donné sa clé : rouvrez l\'installation, puis recommencez.');
      const { uid, token } = request.auth;
      await postes().doc(d.empreinte).set({
        nom: texte(d.nom, 40) || 'PC', creeLe: Timestamp.fromMillis(maintenant()), par: token.email || uid, uid, vueLe: null,
      });
      logger.info(`PC d'installation relié : ${texte(d.nom, 40) || 'PC'}`);
      return { ok: true };
    }
    // Voir et retirer les PC des autres : responsables seulement, comme la liste des personnes.
    verifierAdmin(request, 'adminPersonnes');
    if (d.action === 'lister') {
      const snap = await postes().get();
      return { postes: snap.docs.map((x) => ({ id: x.id, nom: x.get('nom'), par: x.get('par'), creeLe: ms(x.get('creeLe')), vueLe: ms(x.get('vueLe')) || null }))
        .sort((a, b) => b.creeLe - a.creeLe) };
    }
    if (d.action === 'retirer') {
      if (typeof d.id !== 'string' || !/^[0-9a-f]{64}$/.test(d.id)) throw new HttpsError('invalid-argument', 'PC introuvable.');
      await postes().doc(d.id).delete();
      return { ok: true };
    }
    throw new HttpsError('invalid-argument', 'Action inconnue.');
  }

  async function posteDe(cle) {
    if (!cleValide(cle)) throw new HttpsError('invalid-argument', 'Clé de PC manquante.');
    const ref = postes().doc(empreinte(cle));
    const snap = await ref.get();
    const compte = snap.exists ? await auth().getUser(snap.get('uid')).catch((e) => { if (e.code === 'auth/user-not-found') return null; throw e; }) : null;
    if (!compte || compte.disabled || !droits.peut(compte.customClaims || {}, 'gestionPoste')) {
      throw new HttpsError('permission-denied', 'Ce PC n\'est pas relié à Papote. Ouvrez « J\'installe une tablette » dans Papote Admin, puis touchez « Relier ce PC ».');
    }
    if (maintenant() - ms(snap.get('vueLe')) > JOUR_MS) await ref.update({ vueLe: Timestamp.fromMillis(maintenant()) });
    return snap;
  }

  async function posteTablette(request) {
    const d = request.data || {};
    const poste = await posteDe(d.cle);
    if (d.action === 'verifier') return { lignes: [], code: 0 };
    const serie = serieValide(d.serie);
    if (!serie) throw new HttpsError('invalid-argument', 'N° de série de la tablette illisible.');
    if (MODES.includes(d.action)) {
      return noter({ db: db(), serie, modele: texte(d.modele, 80), neuve: d.neuve === true, mode: d.action, numero: texte(d.numero, 20), achat: texte(d.achat, 80) });
    }
    if (d.action !== 'cle' && d.action !== 'retirer-cle') throw new HttpsError('invalid-argument', 'Action inconnue.');
    const fiche = (await db().collection('stock').where('serieAndroid', '==', serie).limit(1).get()).docs[0];
    if (fiche && CHEZ_UN_CLIENT.includes(fiche.get('etat'))) {
      throw new HttpsError('failed-precondition', `Tablette ${fiche.get('ref') || ''} chez un client : dites d'abord dans Papote Admin qu'elle est revenue.`);
    }
    const cles = db().collection('clesTablettes');
    if (d.action === 'cle') {
      const c = nouvelleCle();
      await cles.doc(c.empreinte).set({ serie, creeLe: Timestamp.fromMillis(maintenant()), par: `pc ${poste.get('nom')}` });
      return { lignes: [], code: 0, cleTablette: c.cle };
    }
    const snap = await cles.where('serie', '==', serie).get();
    await Promise.all(snap.docs.map((x) => x.ref.delete()));
    return { lignes: [`${snap.docs.length} clé(s) retirée(s) pour la tablette ${serie}.`], code: 0 };
  }

  return { gestionPoste, posteTablette };
}

module.exports = { brancher };
