// Remise à zéro avant le lancement chez Mamie (05/12) : efface tout ce que les essais ont laissé dans la base, le
// stockage et les comptes, SAUF les achats choisis par Tanguy et la tablette qui part chez Mamie.
// Plus large que repartir-des-tests.js (qui garde tous les achats, les journaux et les comptes).
//
//   remise-a-zero-lancement.bat                                   : ESSAI À BLANC, montre tout, ne change rien
//   ... --tablettes T-003                                         : fiches de stock gardées (déliées de leur famille)
//   ... --garder-achats <id>,<id>   (ou « aucun »)                : achats gardés, avec leurs pièces, cartes SIM,
//                                                                   accessoires et tablettes
//   ... --comptes admin-seul                                      : efface TOUS les comptes sauf ceux qui portent le
//                                                                   badge administrateur (sinon : seuls les comptes
//                                                                   des tablettes et les anonymes sont effacés)
//   ... --sauvegarde "<dossier papote-date>" --oui                : le fait (IRRÉVERSIBLE sans la sauvegarde)
//
// Garde-fous, tous vérifiés AVANT la première écriture (un seul refus : rien n'est changé) :
//  - sans --oui, rien n'est écrit, nulle part ;
//  - projet « papote-famille » seulement, et la base visée est affichée puis à retaper au clavier ;
//  - refusé dès qu'une commande payée avec la clé réelle de Stripe existe (commandes-reelles.js) ;
//  - --oui exige --sauvegarde : une sauvegarde complète (sauvegarder.bat --photos) de CETTE base, de moins de
//    6 heures, photos comprises, et pas plus petite que la base d'aujourd'hui ;
//  - --oui exige --garder-achats (« aucun » pour n'en garder aucun) et --tablettes : rien n'est choisi par oubli ;
//  - un achat ou une tablette demandés mais introuvables, l'achat d'une tablette gardée non gardé : arrêt ;
//  - une collection que cet outil ne connaît pas n'est JAMAIS touchée : elle est signalée ;
//  - pendant l'effacement, les déclencheurs du serveur se taisent (drapeau interne/restauration, comme restaurer.js) :
//    aucun e-mail « vous avez été retiré », aucune notification, aucun appel à Stripe par le serveur.
// Stripe (mode TEST seulement) : comme repartir-des-tests.js, clé sk_test_ demandée au clavier ; Entrée = pas touché.
// Un relevé de tout ce qui a été effacé (chemins seulement) est écrit dans %USERPROFILE%\.papote\.
// Clé d'administration : %USERPROFILE%\.papote\cle-admin-firebase.json (jamais dans le dépôt).
const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');

const PROJET = 'papote-famille';
const AGE_MAX_SAUVEGARDE_MS = 6 * 3600 * 1000;

// Collections effacées en entier (avec leurs sous-collections).
const EFFACEES = [
  'commandes', 'families', 'invites', 'pairings', 'reservations', 'paniers', 'installations', 'codesRemplacement',
  'alertes', 'incidentsAppels', 'declarations', 'suppressions', 'stockage', 'limites', 'contacts', 'campagnes', 'annonces',
  'supportDemandes', 'supportSansReponse', 'supportQuota', 'iaAdminQuota', 'statistiques',
];
// Collections jamais touchées.
const GARDEES = ['config', 'interne', 'validation', 'clesTablettes'];
// Triées achat par achat.
const PAR_ACHAT = ['depenses', 'sims', 'accessoires', 'stock'];
// gestion/ : réglages, compteur des numéros T-0xx et suivi de la boîte des factures gardés (sans courrierVus, les
// vieux e-mails de factures seraient relus et les achats effacés reviendraient) ; clôtures et ventes des essais effacées.
const GESTION_GARDES = ['reglages', 'compteurs', 'courrier', 'courrierVus'];
const GESTION_EFFACES = ['archives', 'automatique', 'stock', 'ventes'];
// Stockage : dossiers effacés en entier ; gestion/depenses/<id>/ et gestion/stock/<id>/ suivent leur fiche.
const DOSSIERS_EFFACES = ['families/', 'gestion/ventes/', 'gestion/archives/', 'gestion/etiquettes/'];
// Une tablette chez un client d'essai redevient prête à partir.
const ETATS_CLIENT = ['envoyee', 'chez-client', 'en-retour'];

const liste = (texte) => String(texte || '').split(',').map((x) => x.trim()).filter(Boolean);
const euros = (centimes) => (centimes == null ? 'prix ?' : `${(centimes / 100).toFixed(2).replace('.', ',')} €`);
const jour = (v) => {
  const d = v && typeof v.toDate === 'function' ? v.toDate() : v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('fr-FR') : '?';
};

// Lit la base et décide de tout, sans rien écrire. Rend { lignes, refus, avertissements, ... } : `refus` non vide =
// rien ne doit être fait. `garderAchats` : null (pas dit), [] (« aucun ») ou des identifiants de dépenses.
async function preparer({ db, auth = null, bucket = null, tablettes = [], garderAchats = null, comptesAdminSeul = false }) {
  const lignes = [];
  const refus = [];
  const avertissements = [];
  const dire = (t = '') => lignes.push(t);
  const refs = tablettes.map((r) => r.toUpperCase());

  const collections = (await db.listCollections()).map((c) => c.id);
  const connues = new Set([...EFFACEES, ...GARDEES, ...PAR_ACHAT, 'gestion']);
  const inconnues = collections.filter((c) => !connues.has(c));
  const lire = async (nom) => (collections.includes(nom) ? (await db.collection(nom).get()).docs : []);
  const [depenses, sims, accessoires, stock, familles, commandes, gestion] = await Promise.all(
    ['depenses', 'sims', 'accessoires', 'stock', 'families', 'commandes', 'gestion'].map(lire));

  // Achats.
  const gardes = new Set(garderAchats || []);
  for (const id of gardes) if (!depenses.some((d) => d.id === id)) refus.push(`Achat « ${id} » introuvable dans la base.`);
  const ms = (d) => { const v = d.get('date'); return v && typeof v.toMillis === 'function' ? v.toMillis() : 0; };
  const tries = depenses.slice().sort((a, b) => ms(a) - ms(b));
  dire(`Achats : ${depenses.length}${garderAchats ? `, dont ${tries.filter((d) => gardes.has(d.id)).length} gardé(s)` : ' (aucun choix donné : --garder-achats)'}`);
  for (const d of tries) {
    const x = d.data();
    dire(`  [${gardes.has(d.id) ? 'GARDÉ ' : 'effacé'}] ${jour(x.date)} · ${x.fournisseur || '?'} · ${x.libelle || '?'} · ${euros(x.montant)} · ${(x.pieces || []).length} pièce(s) · id ${d.id}`);
  }

  // Tablettes du stock : gardée si demandée (--tablettes) ou si son achat est gardé.
  const stockGarde = [];
  const stockEfface = [];
  for (const r of refs) if (!stock.some((d) => String(d.get('ref') || '').toUpperCase() === r)) refus.push(`Tablette ${r} introuvable dans le stock.`);
  dire(`\nTablettes du stock : ${stock.length}`);
  for (const d of stock) {
    const t = d.data();
    const demandee = refs.includes(String(t.ref || '').toUpperCase());
    const garde = demandee || (t.depense && gardes.has(t.depense));
    if (demandee && t.depense && garderAchats && !gardes.has(t.depense)) {
      refus.push(`${t.ref} est gardée mais pas son achat (id ${t.depense}) : ajoutez-le à --garder-achats.`);
    }
    const liee = t.fid || t.commande || t.tabletUid;
    const retour = ETATS_CLIENT.includes(t.etat);
    (garde ? stockGarde : stockEfface).push(d);
    dire(`  [${garde ? 'GARDÉE' : 'effacée'}] ${t.ref || '(sans numéro)'} · ${t.modele || '?'} · série ${t.serieAndroid || '?'} · « ${t.etat || '?'} »`
      + (garde && liee ? ` → déliée de sa famille et de sa commande${retour ? ', redevient « preparee »' : ''}` : ''));
  }

  // Cartes SIM : gardée si son achat est gardé ou si elle est dans une tablette gardée.
  const idsStockGarde = new Set(stockGarde.map((d) => d.id));
  const simsDesTablettes = new Set(stockGarde.map((d) => d.get('simId')).filter(Boolean));
  const simGardee = (d) => (d.get('depense') && gardes.has(d.get('depense'))) || simsDesTablettes.has(d.id) || (d.get('tablette') && idsStockGarde.has(d.get('tablette')));
  const simsGardees = sims.filter(simGardee);
  const simsEffacees = sims.filter((d) => !simGardee(d));
  for (const d of simsGardees) {
    const dep = d.get('depense');
    if (dep && garderAchats && !gardes.has(dep) && depenses.some((x) => x.id === dep)) {
      refus.push(`La carte SIM ${d.get('operateur') || ''} ${d.get('numero') || d.id} est dans une tablette gardée mais pas son achat (id ${dep}) : ajoutez-le à --garder-achats.`);
    }
  }
  dire(`\nCartes SIM : ${sims.length}, dont ${simsGardees.length} gardée(s)`);
  for (const d of sims) dire(`  [${simGardee(d) ? 'GARDÉE' : 'effacée'}] ${d.get('operateur') || '?'} · ${d.get('numero') || 'sans numéro'} · « ${d.get('statut') || '?'} »${d.get('tablette') ? ' · dans une tablette' : ''}`);

  const accGarde = (d) => (d.get('depenses') || []).some((x) => gardes.has(x));
  const accEffaces = accessoires.filter((d) => !accGarde(d));
  dire(`\nAccessoires : ${accessoires.length}, dont ${accessoires.length - accEffaces.length} gardé(s)`);
  for (const d of accessoires) dire(`  [${accGarde(d) ? 'GARDÉ ' : 'effacé'}] ${d.get('nom') || '?'} · ${d.get('quantite') ?? '?'} en stock`);

  // Familles et commandes.
  dire(`\nFamilles effacées : ${familles.length}`);
  const uidsTablettes = new Set();
  for (const d of familles) {
    const [membres, posts] = await Promise.all([d.ref.collection('members').get(), d.ref.collection('posts').get()]);
    const proches = membres.docs.filter((m) => m.get('role') === 'famille').map((m) => m.get('name') || '?');
    membres.docs.filter((m) => m.get('role') === 'tablette').forEach((m) => uidsTablettes.add(m.id));
    dire(`  ${d.get('name') || '?'} · abonnement ${d.get('abonnement.statut') || 'aucun'} · ${posts.size} envoi(s) · proches : ${proches.join(', ') || 'aucun'}`);
  }
  dire(`Commandes effacées : ${commandes.length}`);
  for (const d of commandes) dire(`  ${d.get('code') || d.id} · ${d.get('nom') || d.get('email') || '?'} · ${d.get('expedition') || '?'}`);
  const abonnements = commandes.map((d) => d.id).filter((id) => id.startsWith('sub_'));
  dire(`Stripe (TEST) : ${abonnements.length} abonnement(s) d'essai à arrêter, avec leurs clients.`);

  // Le reste des collections.
  const autres = [];
  for (const nom of EFFACEES.filter((c) => !['families', 'commandes'].includes(c) && collections.includes(c))) {
    const n = (await db.collection(nom).count().get()).data().count;
    autres.push(`${nom} ${n}`);
  }
  dire(`\nJournaux et restes d'essais effacés en entier : ${autres.join(' · ') || 'rien'}`);
  const gestionEffaces = gestion.filter((d) => GESTION_EFFACES.includes(d.id));
  const gestionInconnus = gestion.filter((d) => !GESTION_EFFACES.includes(d.id) && !GESTION_GARDES.includes(d.id));
  dire(`gestion/ : effacés ${gestionEffaces.map((d) => d.id).join(', ') || 'rien'} · gardés ${gestion.filter((d) => GESTION_GARDES.includes(d.id)).map((d) => d.id).join(', ') || 'rien'}`);
  dire(`Jamais touchés : ${GARDEES.filter((c) => collections.includes(c)).join(', ')}`);
  if (inconnues.length) avertissements.push(`Collections inconnues de cet outil, PAS touchées : ${inconnues.join(', ')}`);
  if (gestionInconnus.length) avertissements.push(`Documents gestion/ inconnus de cet outil, PAS touchés : ${gestionInconnus.map((d) => d.id).join(', ')}`);

  // Comptes : ceux des tablettes (elles repartent avec un compte neuf) et les comptes anonymes. Jamais un compte
  // avec une adresse e-mail hors tablette, jamais un administrateur.
  for (const d of stock) [d.get('tabletUid'), d.get('callsUid')].filter(Boolean).forEach((u) => uidsTablettes.add(u));
  for (const d of await lire('pairings')) [d.get('tabletUid'), d.get('callsUid')].filter(Boolean).forEach((u) => uidsTablettes.add(u));
  const comptesEffaces = [];
  let comptesGardes = 0;
  const gardesNoms = [];
  if (auth) {
    let jeton;
    do {
      const r = await auth.listUsers(1000, jeton);
      for (const u of r.users) {
        const adminOuPersonne = (u.customClaims && u.customClaims.admin) || (u.email && !uidsTablettes.has(u.uid));
        const anonyme = !u.email && !u.providerData.length;
        const estAdmin = !!(u.customClaims && u.customClaims.admin);
        // --comptes admin-seul : tout part sauf les comptes qui portent le badge administrateur.
        const efface = comptesAdminSeul ? !estAdmin : !adminOuPersonne && (uidsTablettes.has(u.uid) || anonyme);
        if (efface) comptesEffaces.push({ uid: u.uid, quoi: uidsTablettes.has(u.uid) ? 'tablette' : anonyme ? 'anonyme' : 'personne' });
        else { comptesGardes += 1; gardesNoms.push(`${u.email || u.uid}${estAdmin ? ' (administrateur)' : ''}`); }
      }
      jeton = r.pageToken;
    } while (jeton);
    const nb = (q) => comptesEffaces.filter((c) => c.quoi === q).length;
    dire(`\nComptes effacés : ${nb('tablette')} de tablette, ${nb('anonyme')} anonyme(s), ${nb('personne')} avec adresse e-mail`);
    dire(`Comptes gardés : ${comptesGardes}`);
    for (const n of gardesNoms) dire(`  [GARDÉ ] ${n}`);
    if (comptesAdminSeul && !comptesGardes) refus.push('--comptes admin-seul : aucun compte ne porte le badge administrateur, tous seraient effacés (badge-admin.bat d\'abord).');
  }

  // Stockage.
  const depEffacees = depenses.filter((d) => !gardes.has(d.id));
  const dossiers = [...DOSSIERS_EFFACES, ...depEffacees.map((d) => `gestion/depenses/${d.id}/`), ...stockEfface.map((d) => `gestion/stock/${d.id}/`)];
  let fichiers = null;
  if (bucket) {
    fichiers = 0;
    for (const prefix of dossiers) fichiers += (await bucket.getFiles({ prefix }))[0].length;
    dire(`Stockage : ${fichiers} fichier(s) effacé(s) (photos et vidéos des familles, étiquettes, factures et clôtures d'essai, pièces des achats effacés)`);
  }

  return {
    lignes, refus, avertissements, collections, abonnements, dossiers, fichiers, comptesEffaces,
    depEffacees, stockGarde, stockEfface, simsEffacees, accEffaces, gestionEffaces,
  };
}

// Vérifie la sauvegarde exigée par --oui. Rend la liste des refus (vide = bonne).
function controlerSauvegarde(entete, { base, projet, documentsBase, maintenant = Date.now() }) {
  const refus = [];
  if (!entete || !entete.complete) return ['La sauvegarde n\'est pas complète (pas d\'en-tête « complete »).'];
  if (entete.projet !== projet) refus.push(`La sauvegarde vient du projet « ${entete.projet} », pas de « ${projet} ».`);
  if (entete.base !== base) refus.push(`La sauvegarde vient de la base « ${entete.base} », pas de « ${base} ».`);
  if (!entete.photos) refus.push('La sauvegarde ne contient pas les photos : la refaire avec --photos.');
  const age = maintenant - Date.parse(entete.le);
  if (!(age >= 0 && age <= AGE_MAX_SAUVEGARDE_MS)) refus.push(`La sauvegarde date du ${new Date(entete.le).toLocaleString('fr-FR')} : il en faut une de moins de 6 heures.`);
  const lus = (entete.documents && entete.documents.lignes) || 0;
  if (documentsBase != null && lus < documentsBase * 0.95) refus.push(`La sauvegarde contient ${lus} documents, la base ${documentsBase} : elle est incomplète.`);
  return refus;
}

// Tous les documents de la base, sous-collections comprises (une lecture par document, comme la sauvegarde).
async function compterDocuments(db) {
  let n = 0;
  await require('./sauvegarde-lib').parcourir(db, () => { n += 1; });
  return n;
}

// Efface et met à jour, d'après un plan de preparer(). `attente` : ms entre la pose du drapeau et la première
// écriture (les fonctions gardent l'ancien drapeau 60 s en mémoire) ; 0 seulement dans les essais.
async function executer({ db, auth = null, bucket = null, plan, attente = 70000, dire = () => {} }) {
  const { FieldValue, Timestamp } = require('firebase-admin/firestore');
  const releve = { le: new Date().toISOString(), documents: [], dossiers: plan.dossiers, comptes: plan.comptesEffaces.map((c) => c.uid) };
  const drapeau = db.doc('interne/restauration');
  await drapeau.set({ enCours: true, debut: FieldValue.serverTimestamp(), jusque: Timestamp.fromMillis(Date.now() + 2 * 3600 * 1000), fin: null });
  if (attente) dire(`Le serveur est mis en silence ; attente de ${Math.round(attente / 1000)} s avant d'effacer…`);
  await new Promise((r) => setTimeout(r, attente));
  try {
    // 1. Stockage (les fichiers d'abord : une fiche effacée ne laisse pas de fichier orphelin).
    if (bucket) for (const prefix of plan.dossiers) await bucket.deleteFiles({ prefix, force: true });
    // 2. Collections effacées en entier.
    for (const nom of EFFACEES.filter((c) => plan.collections.includes(c))) {
      await db.recursiveDelete(db.collection(nom));
      releve.documents.push(`${nom}/*`);
      dire(`  ${nom} : effacé`);
    }
    // 3. Achats, cartes SIM, accessoires, tablettes non gardés ; documents gestion/ des essais.
    for (const d of [...plan.depEffacees, ...plan.simsEffacees, ...plan.accEffaces, ...plan.stockEfface, ...plan.gestionEffaces]) {
      await db.recursiveDelete(d.ref);
      releve.documents.push(d.ref.path);
    }
    dire(`  achats ${plan.depEffacees.length}, cartes SIM ${plan.simsEffacees.length}, accessoires ${plan.accEffaces.length}, tablettes ${plan.stockEfface.length} : effacés`);
    // 4. Tablettes gardées : déliées de leur famille et de leur commande.
    for (const d of plan.stockGarde) {
      const t = d.data();
      if (!(t.fid || t.commande || t.tabletUid || t.callsUid)) continue;
      const retour = ETATS_CLIENT.includes(t.etat);
      await d.ref.update({
        commande: null, fid: null, tabletUid: null, callsUid: null, alerteJumelage: null, jumeleeLe: FieldValue.delete(),
        ...(retour ? { etat: 'preparee', historique: FieldValue.arrayUnion({ le: Date.now(), etat: 'preparee', par: 'remise à zéro du lancement' }) } : {}),
        majLe: FieldValue.serverTimestamp(),
      });
      dire(`  ${t.ref || d.id} : déliée${retour ? ', « preparee »' : ''}`);
    }
    await new Promise((r) => setTimeout(r, attente ? 5000 : 0));
  } finally {
    await drapeau.set({ enCours: false, fin: FieldValue.serverTimestamp() }, { merge: true });
  }
  // 5. Comptes (après la base : plus aucune fiche ne les cite).
  if (auth && plan.comptesEffaces.length) {
    const uids = plan.comptesEffaces.map((c) => c.uid);
    for (let i = 0; i < uids.length; i += 1000) await auth.deleteUsers(uids.slice(i, i + 1000));
    dire(`  comptes : ${uids.length} effacé(s)`);
  }
  return releve;
}

module.exports = { preparer, executer, controlerSauvegarde, compterDocuments, EFFACEES, GARDEES, PAR_ACHAT, GESTION_GARDES, GESTION_EFFACES, PROJET };

// ---------- Ligne de commande ----------
function option(nom) {
  const i = process.argv.indexOf(`--${nom}`);
  return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1].trim() : '';
}
function demander(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((ok) => {
    let rendu = false;
    rl.question(question, (r) => { rendu = true; rl.close(); ok(r.trim()); });
    rl.on('close', () => { if (!rendu) ok(''); });
  });
}

async function main() {
  const admin = require('firebase-admin');
  const { ouvrirBase } = require('./base');
  const { refuserSiCommandesReelles } = require('./commandes-reelles');
  const lib = require('./sauvegarde-lib');
  const cheminCle = process.env.PAPOTE_CLE_ADMIN || path.join(os.homedir(), '.papote', 'cle-admin-firebase.json');
  if (!fs.existsSync(cheminCle)) { console.error(`Clé introuvable : ${cheminCle}`); process.exit(1); }
  const cle = require(cheminCle);
  if (cle.project_id !== PROJET) { console.error(`ARRÊT : cette clé est celle du projet « ${cle.project_id} », pas de « ${PROJET} ». Rien n'a été changé.`); process.exit(1); }
  const oui = process.argv.includes('--oui');
  const achats = option('garder-achats');
  const garderAchats = !achats ? null : achats.toLowerCase() === 'aucun' ? [] : liste(achats);
  const tablettes = liste(option('tablettes'));
  const dossierSauvegarde = option('sauvegarde');
  const choixComptes = option('comptes');
  if (choixComptes && choixComptes !== 'admin-seul') { console.error(`ARRÊT : --comptes « ${choixComptes} » inconnu (seul « admin-seul » existe). Rien n'a été changé.`); process.exit(1); }
  const comptesAdminSeul = choixComptes === 'admin-seul';

  const app = admin.initializeApp({ credential: admin.credential.cert(cle) });
  const db = await ouvrirBase(app);
  const base = db.databaseId || '(default)';
  const auth = admin.auth(app);
  const bucket = admin.storage(app).bucket(process.env.BUCKET_STORAGE || 'papote-famille-eu');
  if (await refuserSiCommandesReelles(db, 'remise-a-zero-lancement')) process.exit(1);

  console.log(`Projet ${cle.project_id} · base « ${base} »${oui ? '' : ' · ESSAI À BLANC : rien ne sera changé'}\n`);
  const plan = await preparer({ db, auth, bucket, tablettes, garderAchats, comptesAdminSeul });
  for (const l of plan.lignes) console.log(l);
  for (const a of plan.avertissements) console.log(`\nATTENTION : ${a}`);

  const refus = plan.refus.slice();
  if (oui) {
    if (!garderAchats) refus.push('--garder-achats manque (« --garder-achats aucun » pour n\'en garder aucun).');
    if (!tablettes.length) refus.push('--tablettes manque (par exemple --tablettes T-003).');
    if (!dossierSauvegarde || !fs.existsSync(dossierSauvegarde)) refus.push('--sauvegarde "<dossier papote-date>" manque ou est introuvable : lancer d\'abord sauvegarder.bat --photos.');
    else {
      let entete = null;
      try { entete = await lib.verifierDossier(dossierSauvegarde); } catch (e) { refus.push(`Sauvegarde illisible : ${e.message}`); }
      if (entete) refus.push(...controlerSauvegarde(entete, { base, projet: cle.project_id, documentsBase: await compterDocuments(db) }));
    }
  }
  if (refus.length) {
    console.error(`\nARRÊT, rien n'a été changé :\n${refus.map((r) => `  - ${r}`).join('\n')}`);
    process.exit(1);
  }
  if (!oui) {
    console.log('\nESSAI À BLANC : rien n\'a été changé. Pour le faire : mêmes options, plus --sauvegarde "<dossier>" --oui.');
    return;
  }

  const tape = await demander(`\nTout ce qui est marqué « effacé » ci-dessus va disparaître de la base « ${base} ».\nPour confirmer, tapez le nom de la base (Entrée = annuler) : `);
  if (tape !== base) { console.log('Annulé : rien n\'a été changé.'); return; }

  // Stripe d'abord (le serveur pourrait sinon recréer une commande à l'arrêt de l'abonnement).
  if (plan.abonnements.length) {
    const secret = process.env.STRIPE_SECRET || await demander('Clé secrète Stripe de TEST (sk_test_…, Entrée pour ne pas toucher Stripe) : ');
    if (!secret) console.log('Stripe : pas touché (arrêter les abonnements d\'essai à la main dans Stripe, mode test).');
    else if (!secret.startsWith('sk_test_')) { console.error('ARRÊT : seule une clé de TEST (sk_test_…) est acceptée. Rien n\'a été changé.'); process.exit(1); } else {
      let Stripe;
      try { Stripe = require('stripe'); } catch (e) { Stripe = require(path.join(__dirname, '..', 'stripe', 'node_modules', 'stripe')); }
      const stripe = Stripe(secret);
      const clients = new Set();
      for (const id of plan.abonnements) {
        try {
          const abo = await stripe.subscriptions.retrieve(id);
          clients.add(abo.customer);
          // Marque d'annulation par l'admin AVANT l'arrêt : le serveur ne tente pas de prélever le « dernier mois »
          // (prelevementDernierMois), qui échouait sur le client effacé juste après (alertes du 05/12).
          if (abo.status !== 'canceled') {
            await stripe.subscriptions.update(id, { metadata: { annulation: 'remise-a-zero' } });
            await stripe.subscriptions.cancel(id);
          }
          console.log(`  ${id} : arrêté`);
        } catch (e) { console.log(`  ${id} : ${e.message}`); }
      }
      for (const c of clients) await stripe.customers.del(c).then(() => console.log(`  client ${c} : effacé`)).catch((e) => console.log(`  client ${c} : ${e.message}`));
    }
  }

  const releve = await executer({ db, auth, bucket, plan, dire: (t) => console.log(t) });
  const fichier = path.join(os.homedir(), '.papote', `remise-a-zero-lancement-${Date.now()}.json`);
  fs.writeFileSync(fichier, JSON.stringify({ base, sauvegarde: dossierSauvegarde, ...releve }, null, 1));
  console.log(`\nTerminé. Relevé de ce qui a été effacé : ${fichier}`);
  console.log(`Pour revenir en arrière : restaurer.bat "${dossierSauvegarde}" --oui --effacer --comptes --photos`);
}

if (require.main === module) {
  main().then(() => process.exit(0)).catch((e) => { console.error(`Erreur : ${e.message}`); process.exit(1); });
}
