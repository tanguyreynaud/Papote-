// Mises à jour à distance des tablettes : savoir qu'une tablette n'a PAS pris une version publiée (Tanguy, 08/12).
//
// Ce soir-là, la version 240 publiée « pour les tablettes de test » n'a été reçue par personne : T-003, remise à l'état
// usine puis réinstallée sans l'option « canal test », était repassée sur le canal normal. Le script disait « publiée »,
// la tablette se croyait à jour, et rien ni personne ne voyait l'écart. La mise à jour à distance est le seul moyen de
// corriger une tablette chez un client : un écart doit se voir tout seul.
//
// Chaque heure (releverMaj, lancé juste avant le bilan de surveillance : pas de nouvelle tâche planifiée) :
//   - les deux fichiers de version publiés sont lus là où les tablettes les lisent (papote-maj.web.app) ;
//   - chaque tablette reliée à une famille est comparée à la version de SON canal. La tablette remonte avec son signe
//     « en ligne » : maj = { canal, code, etat, etatLe } (Sync.java, à partir de la version qui suit la 2.99.133).
//     Une tablette d'avant ne remonte que appVersion : elle est comptée sur le canal normal, et comparée par son nom
//     de version ;
//   - une tablette en retard ET en ligne compte un « passage » par heure ; éteinte ou sans réseau, elle n'en compte
//     pas (elle prendra la version à son retour, ce n'est pas une panne de mise à jour).
// Le constat (constatMaj, lu par surveillance.js) donne :
//   - à 6 passages (6 heures en ligne sans prendre la version) : un e-mail à Papote, une fois par tablette et par
//     version, avec la raison donnée par la tablette (ou, pour une tablette d'avant, la dernière ligne « Mise à jour »
//     de son journal) ;
//   - une version de test publiée depuis 6 heures qu'AUCUNE tablette n'a prise (le cas du 08/12) : un e-mail. Une
//     tablette d'essai pas encore reliée à une famille compte aussi : elle écrit son numéro de version dans son code de
//     jumelage (pairings/{code}.version). Tanguy, 28/12 : e-mail reçu alors que T-004, sans famille, l'avait prise ;
//   - les fichiers de version illisibles 3 heures de suite : un e-mail (plus aucune tablette ne peut se mettre à jour) ;
//   - la ligne « Mises à jour des tablettes » du tableau « État de Papote » de l'admin.
//
// interne/majTablettes : { releveLe, publications: { stable|test: { code, nom, vueLe } }, fluxEchecs, fluxErreur,
//   compte: { total, aJour, test, inconnu, prisTest, prisTestSansFamille? }, suivis: { 'fid/uid': { cible, cibleNom, cumul, enLigneDepuis, depuis, version,
//   code, canal, canalConnu, etat, etatLe, journal, famille, enLigne } } } (seulement les tablettes en retard).
// Coût : 2 petites requêtes web et 1 lecture par tablette, par heure (+ 1 requête sur les codes de jumelage tant qu'une
// version de test n'a été vue nulle part) ; 1 écriture seulement quand le relevé change.

const DOCUMENT = 'interne/majTablettes';
const FLUX = { stable: 'https://papote-maj.web.app/version.json', test: 'https://papote-maj.web.app/version-test.json' };
const MINUTE = 60e3;
const HEURE = 60 * MINUTE;
const PASSAGES = 6; // heures en ligne sans prendre la version, avant l'e-mail
const DELAI_TEST = 6 * HEURE; // version de test que personne n'a prise
const EN_LIGNE = 30 * MINUTE; // signe « en ligne » toutes les 10 min
const FLUX_EN_PANNE = 3; // lectures ratées d'affilée (une par heure)
// Sans Wi-Fi, la tablette attend 3 jours avant de télécharger par la carte SIM (MajGarde, lot conso du 17/12) et le
// dit (« … téléchargement en Wi-Fi, ou par la carte SIM le … ») : pas d'e-mail pendant cette attente voulue (Tanguy,
// 20/12 : e-mail reçu pour T-003, qui attendait). Après 3 jours et 6 heures, l'e-mail part comme avant.
const ATTENTE_WIFI = 3 * 24 * HEURE;
const attendLeWifi = (s, maintenant) => /t[ée]l[ée]chargement en Wi-?Fi/i.test((s && s.etat) || '')
  && !!ms(s.depuis) && maintenant - ms(s.depuis) < ATTENTE_WIFI + PASSAGES * HEURE;

const ms = (v) => (v && typeof v.toMillis === 'function' ? v.toMillis() : v instanceof Date ? v.getTime() : typeof v === 'number' ? v : null);
const pluriel = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;
const heureParis = (t) => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).replace(':', ' h ').replace(/(^| )1 /, '$11er ');
const nomCanal = (c) => (c === 'test' ? 'test' : 'normal');

// « 2.99.132 » contre « 2.99.133 » : négatif, 0 ou positif. Une version absente compte comme la plus ancienne.
function comparer(a, b) {
  const pa = String(a || '0').split('.').map((n) => Number(n) || 0);
  const pb = String(b || '0').split('.').map((n) => Number(n) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

// Un fichier de version tel que la tablette l'accepte : { code, nom }, ou une erreur.
function lireEntree(texte) {
  const j = JSON.parse(String(texte).replace(/^﻿/, ''));
  if (!Number.isInteger(j.versionCode) || j.versionCode <= 0 || typeof j.versionName !== 'string' || !j.versionName) throw new Error('contenu inattendu');
  return { code: j.versionCode, nom: j.versionName };
}

// Les deux fichiers en ligne : { stable: { code, nom } | null, test: … | null, erreurs: [texte] }.
async function fluxEnLigne({ chercher = fetch, adresses = FLUX } = {}) {
  const r = { stable: null, test: null, erreurs: [] };
  await Promise.all(Object.entries(adresses).map(async ([canal, url]) => {
    try {
      const rep = await chercher(url, { signal: AbortSignal.timeout(15000), headers: { 'Cache-Control': 'no-cache' } });
      if (!rep.ok) throw new Error(`réponse ${rep.status}`);
      r[canal] = lireEntree(await rep.text());
    } catch (e) {
      r.erreurs.push(`${canal === 'test' ? 'version-test.json' : 'version.json'} : ${e.message}`);
    }
  }));
  return r;
}

// La tablette a-t-elle au moins cette version ? Par numéro si elle le remonte, sinon par nom.
function aLaVersion(t, cible) {
  if (!cible) return true;
  if (Number.isInteger(t.code)) return t.code >= cible.code;
  return comparer(t.version, cible.nom) >= 0;
}

// Dernière ligne « Mise à jour… » du journal de la tablette (texte de families/{fid}/logs/{uid}.lines), ou null.
function ligneJournal(lines) {
  if (typeof lines !== 'string') return null;
  const l = lines.split('\n').filter((x) => /mise à jour/i.test(x));
  return l.length ? l[l.length - 1].trim().slice(0, 200) : null;
}

// Le relevé, sans base (essais) : tablettes = [{ cle: 'fid/uid', fid, uid, version, lastOnline (ms),
//   maj: { canal, code, etat, etatLe (ms) } | null }], flux = { stable, test, erreurs }, avant = le document d'avant.
// sansFamille : tablettes sans famille qui ont la version de test (testSansFamille), retenu tant que cette version est en test.
// Rend le nouveau document (dates en millisecondes).
function releve({ tablettes, flux, avant = {}, maintenant, sansFamille = 0 }) {
  const publications = {};
  for (const canal of ['stable', 'test']) {
    const p = (avant.publications || {})[canal] || null;
    const f = flux[canal];
    // Fichier illisible cette fois-ci : ce qu'on savait reste vrai.
    publications[canal] = !f ? p : p && p.code === f.code ? { ...p, nom: f.nom } : { code: f.code, nom: f.nom, vueLe: maintenant };
  }
  const illisible = !flux.stable || !flux.test;
  const fluxEchecs = illisible ? (avant.fluxEchecs || 0) + 1 : 0;
  const suivis = {};
  const compte = { total: tablettes.length, aJour: 0, test: 0, inconnu: 0, prisTest: 0 };
  for (const t of tablettes) {
    const maj = t.maj && typeof t.maj === 'object' ? t.maj : null;
    const canalConnu = !!(maj && (maj.canal === 'test' || maj.canal === 'stable'));
    const canal = maj && maj.canal === 'test' ? 'test' : 'stable';
    const vue = { version: t.version || null, code: maj && Number.isInteger(maj.code) ? maj.code : null };
    // Jamais donné de version (tablette reliée mais pas encore allumée chez le client) : rien à comparer.
    if (!vue.version && vue.code == null) { compte.inconnu++; compte.muettes = (compte.muettes || 0) + 1; continue; }
    if (canal === 'test') compte.test++;
    if (!canalConnu) compte.inconnu++;
    const test = publications.test;
    if (test && publications.stable && test.code > publications.stable.code && aLaVersion(vue, test)) compte.prisTest++;
    const cible = publications[canal];
    if (aLaVersion(vue, cible)) { compte.aJour++; continue; }
    const p = (avant.suivis || {})[t.cle];
    const meme = p && p.cible === cible.code;
    const enLigne = !!t.lastOnline && maintenant - t.lastOnline < EN_LIGNE;
    suivis[t.cle] = {
      cible: cible.code, cibleNom: cible.nom,
      // Temps en ligne sans prendre la version : « cumul » (les périodes finies) + la période en cours, qui a
      // commencé à « enLigneDepuis ». Rien ne change d'une heure à l'autre tant que la tablette ne bouge pas : le
      // document n'est donc pas réécrit à chaque passage (coût, parcours/cout.parcours.js).
      cumul: (meme ? p.cumul || 0 : 0) + (meme && p.enLigneDepuis && !enLigne ? Math.max(0, maintenant - p.enLigneDepuis) : 0),
      enLigneDepuis: !enLigne ? null : meme && p.enLigneDepuis ? p.enLigneDepuis : maintenant,
      depuis: meme && p.depuis ? p.depuis : maintenant,
      version: vue.version, code: vue.code, canal, canalConnu, enLigne,
      etat: maj && typeof maj.etat === 'string' && maj.etat ? maj.etat.slice(0, 200) : null,
      etatLe: maj ? ms(maj.etatLe) : null,
      journal: meme && p.journal ? p.journal : null,
      famille: meme && p.famille ? p.famille : null,
    };
  }
  const testAvant = (avant.publications || {}).test;
  const deja = testAvant && publications.test && testAvant.code === publications.test.code ? (avant.compte || {}).prisTestSansFamille || 0 : 0;
  if (sansFamille || deja) compte.prisTestSansFamille = Math.max(sansFamille, deja);
  return { releveLe: maintenant, publications, fluxEchecs, fluxErreur: illisible ? flux.erreurs.join(' ; ').slice(0, 300) : null, compte, suivis };
}

// Passages d'une heure où la tablette était en ligne sans avoir pris sa version (le passage en cours compte).
function passages(s, maintenant) {
  const enCours = s && s.enLigneDepuis ? Math.max(0, maintenant - s.enLigneDepuis) + HEURE : 0;
  return Math.floor((((s && s.cumul) || 0) + enCours + 10 * 60 * 1000) / HEURE);
}

// Deux relevés disent-ils la même chose, à l'heure du relevé près ?
function pareil(a, b) {
  const sans = (d) => JSON.stringify({ ...d, releveLe: null });
  return sans(a) === sans(b);
}

// Combien de tablettes SANS famille ont la version de test. Cherché seulement si une version de test est en cours et
// qu'on ne l'a encore vue sur aucune tablette sans famille ; une erreur de lecture ne bloque pas le relevé (0).
async function testSansFamille({ db, flux, avant, reliees }) {
  if (!flux.test || !flux.stable || flux.test.code <= flux.stable.code) return 0;
  const vue = (avant.publications || {}).test;
  if (vue && vue.code === flux.test.code && (avant.compte || {}).prisTestSansFamille) return 0;
  try {
    const codes = await db.collection('pairings').where('version', '>=', flux.test.code).limit(50).get();
    return new Set(codes.docs.map((d) => d.get('tabletUid')).filter((uid) => uid && !reliees.has(uid))).size;
  } catch (e) {
    console.warn('Mises à jour : tablettes sans famille illisibles', e.message);
    return 0;
  }
}

// Le relevé de l'heure, avec la base. Ne lève pas d'erreur pour un fichier de version illisible (c'est compté).
async function releverMaj({ db, lireFlux = fluxEnLigne, maintenant = Date.now() }) {
  const ref = db.doc(DOCUMENT);
  const [snap, flux, membres] = await Promise.all([
    ref.get(),
    lireFlux().catch((e) => ({ stable: null, test: null, erreurs: [e.message] })),
    db.collectionGroup('members').where('role', '==', 'tablette').select('appVersion', 'maj', 'lastOnline').get(),
  ]);
  const tablettes = membres.docs.map((d) => ({
    cle: `${d.ref.parent.parent.id}/${d.id}`, fid: d.ref.parent.parent.id, uid: d.id,
    version: d.get('appVersion') || null, lastOnline: ms(d.get('lastOnline')), maj: d.get('maj') || null,
  }));
  const sansFamille = await testSansFamille({ db, flux, avant: snap.exists ? snap.data() : {}, reliees: new Set(tablettes.map((t) => t.uid)) });
  const doc = releve({ tablettes, flux, avant: snap.exists ? snap.data() : {}, maintenant, sansFamille });
  // Pour l'e-mail : le nom de la famille, et la dernière ligne du journal d'une tablette qui ne dit pas pourquoi.
  // Lu une seule fois par tablette en retard, au moment où elle atteint le seuil.
  for (const [cle, s] of Object.entries(doc.suivis)) {
    if (passages(s, maintenant) < PASSAGES || s.famille) continue;
    const [fid, uid] = cle.split('/');
    const [famille, journal] = await Promise.all([
      db.doc(`families/${fid}`).get().then((f) => f.get('name') || 'sans nom').catch(() => 'sans nom'),
      s.etat ? null : db.doc(`families/${fid}/logs/${uid}`).get().then((j) => ligneJournal(j.get('lines'))).catch(() => null),
    ]);
    s.famille = famille;
    s.journal = journal;
  }
  const avant = snap.exists ? snap.data() : null;
  // Écrit seulement si le relevé change (coût : rien à écrire d'heure en heure quand tout va bien).
  if (!avant || !pareil(avant, doc)) await ref.set(doc);
  return doc;
}

// Le relevé a échoué (index.js) : noté sur le document, pour que le bilan le dise. Le relevé réussi suivant l'efface.
async function noterEchec({ db, erreur, maintenant = Date.now() }) {
  const ref = db.doc(DOCUMENT);
  const avant = (await ref.get()).data() || {};
  await ref.set({ echecDepuis: ms(avant.echecDepuis) || maintenant, echecErreur: String(erreur || 'raison inconnue').slice(0, 300) }, { merge: true });
}

// Ce que dit la tablette, pour l'e-mail.
function raison(s) {
  if (s.etat) return `Ce que dit la tablette${s.etatLe ? ` (le ${heureParis(s.etatLe)})` : ''} : « ${s.etat} ».`;
  if (s.journal) return `La tablette ne dit pas encore pourquoi (version d'avant). Dernière ligne de son journal : « ${s.journal} ».`;
  return 'La tablette ne dit pas pourquoi : sa version ne remonte pas encore la raison, et son journal n\'en parle pas.';
}

// Le constat, d'après le document seul : { ligne: { sujet, titre, etat, texte }, problemes: [{ cle, titre, detail }] }.
function constatMaj(doc, maintenant) {
  const titre = 'Mises à jour des tablettes';
  const d = doc || {};
  const releveLe = ms(d.releveLe);
  if (!releveLe) return { ligne: { sujet: 'maj', titre, etat: 'ok', texte: 'Pas encore de relevé : le premier arrive à la prochaine heure pile.' }, problemes: [] };
  const problemes = [];
  const pub = d.publications || {};
  const compte = d.compte || {};
  const suivis = Object.entries(d.suivis || {});
  const aujourdhui = new Date(maintenant).toISOString().slice(0, 10);

  if ((d.fluxEchecs || 0) >= FLUX_EN_PANNE) {
    problemes.push({ cle: `maj-flux:${aujourdhui}`, titre: 'Les fichiers de version des tablettes ne répondent plus',
      detail: `Depuis ${d.fluxEchecs} heures, papote-maj.web.app ne donne plus les versions (${d.fluxErreur || 'raison inconnue'}). Tant que cela dure, aucune tablette ne peut se mettre à jour. Donner ce message à Claude.` });
  }

  if (ms(d.echecDepuis) && maintenant - ms(d.echecDepuis) >= FLUX_EN_PANNE * HEURE) {
    problemes.push({ cle: `maj-releve:${aujourdhui}`, titre: 'Le relevé des mises à jour des tablettes est arrêté',
      detail: `Depuis le ${heureParis(ms(d.echecDepuis))}, le serveur n'arrive plus à vérifier que les tablettes prennent leur version (${d.echecErreur || 'raison inconnue'}). Les mises à jour elles-mêmes ne sont pas touchées, mais une tablette en retard ne serait plus signalée. Donner ce message à Claude.` });
  }

  const enRetard = suivis.filter(([, s]) => passages(s, maintenant) >= PASSAGES && !attendLeWifi(s, maintenant));
  for (const [cle, s] of enRetard) {
    problemes.push({ cle: `maj:${cle}:${s.cible}`,
      titre: `Tablette de la famille ${s.famille || 'sans nom'} pas à jour : version ${s.version || 'inconnue'} au lieu de ${s.cibleNom}`,
      detail: `Elle est en ligne mais n'a pas pris la version ${s.cibleNom}, publiée pour son canal (${nomCanal(s.canal)}${s.canalConnu ? '' : ', supposé : elle ne remonte pas encore son canal'}), en ${PASSAGES} heures ou plus. ${raison(s)} À faire : admin, page de la tablette, Actions, « Mettre à jour maintenant » ; sa réponse dit ce qui bloque. Si rien ne change, donner cette réponse à Claude.` });
  }

  const test = pub.test;
  const stable = pub.stable;
  const testSeul = !!(test && stable && test.code > stable.code);
  const prisTest = (compte.prisTest || 0) + (compte.prisTestSansFamille || 0);
  const testOublie = testSeul && maintenant - (ms(test.vueLe) || maintenant) >= DELAI_TEST && !prisTest;
  if (testOublie) {
    problemes.push({ cle: `maj-test-personne:${test.code}`, titre: `La version de test ${test.nom} n'a été prise par aucune tablette`,
      detail: `Elle est publiée pour les tablettes de test depuis le ${heureParis(ms(test.vueLe))}. ${compte.test
        ? `${pluriel(compte.test, 'tablette est', 'tablettes sont')} sur le canal test et ne l'${compte.test > 1 ? 'ont' : 'a'} pas prise.`
        : 'Aucune tablette n\'est sur le canal test : personne ne peut la recevoir.'} Pour l'essayer : passer une tablette sur le canal test (admin, page de la tablette, Actions, « Canal des versions »), ou demander à Claude de la donner à toutes les tablettes.` });
  }

  const attente = suivis.filter(([, s]) => passages(s, maintenant) < PASSAGES);
  const enLigne = attente.filter(([, s]) => s.enLigne).length;
  const absentes = attente.length - enLigne;
  const arrete = ms(d.echecDepuis);
  const morceaux = [
    (d.fluxEchecs || 0) >= FLUX_EN_PANNE ? 'les fichiers de version ne répondent plus' : null,
    enRetard.length ? `${pluriel(enRetard.length, 'tablette en ligne n\'a', 'tablettes en ligne n\'ont')} pas pris sa version en ${PASSAGES} heures` : null,
    testOublie ? `la version de test ${test.nom} n'a été prise par aucune tablette` : null,
    enLigne ? `${pluriel(enLigne, 'tablette n\'a', 'tablettes n\'ont')} pas encore la dernière version (e-mail au bout de ${PASSAGES} heures en ligne)` : null,
    absentes ? `${pluriel(absentes, 'tablette éteinte ou sans réseau la prendra', 'tablettes éteintes ou sans réseau la prendront')} à son retour` : null,
    arrete ? `relevé arrêté depuis le ${heureParis(arrete)}` : null,
  ].filter(Boolean);
  const etat = problemes.length ? 'panne' : morceaux.length ? 'attention' : 'ok';
  let texte;
  if (morceaux.length) texte = `${morceaux.join(' ; ')}.`.replace(/^./, (c) => c.toUpperCase());
  else if (!compte.total) texte = `Aucune tablette en service. Version publiée : ${stable ? stable.nom : 'inconnue'}${testSeul ? `, en test : ${test.nom}` : ''}.`;
  else {
    texte = `${compte.total > 1 ? `Les ${compte.total} tablettes ont la version de leur canal` : 'La tablette a la version de son canal'} (${stable ? stable.nom : 'inconnue'}${testSeul ? `, en test : ${test.nom} sur ${prisTest}` : ''}).`;
  }
  return { ligne: { sujet: 'maj', titre, etat, texte }, problemes };
}

module.exports = {
  DOCUMENT, FLUX, PASSAGES, DELAI_TEST, EN_LIGNE, FLUX_EN_PANNE,
  comparer, lireEntree, fluxEnLigne, aLaVersion, ligneJournal, releve, testSansFamille, releverMaj, constatMaj, raison, pareil, passages, noterEchec,
};
