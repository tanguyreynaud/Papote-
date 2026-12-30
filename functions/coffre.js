// Copie de secours de chaque nuit (plan de Tanguy du 15/12) : la base, les comptes, les photos et les vidéos partent
// dans un « coffre », un espace de stockage Google ouvert sur un AUTRE compte Google que celui de Papote. Ce compte de
// service n'y a qu'un droit : déposer (rôle « Créateur des objets Storage »). Il ne peut ni lire, ni remplacer, ni
// effacer ce qui y est : une erreur, un compte piraté ou un projet supprimé ici n'atteignent pas les copies.
// Procédure et réglages : docs/surveillance/COFFRE.md. Récupération : outils/admin/coffre-recuperer.js.
//
// ÉTEINT tant que BUCKET_COFFRE (functions/.env) est vide : la fonction sort tout de suite. Ne jamais écrire ici un nom
// de bucket qui n'existe pas encore : les noms sont mondiaux, n'importe qui pourrait le prendre et recevoir les données.
//
// Ce qui est déposé :
//   base/papote-<date>/       documents.jsonl.gz, comptes.jsonl.gz, mots-de-passe.jsonl.gz, fichiers.jsonl.gz puis
//                             entete.json EN DERNIER (sans lui, la copie est incomplète). Même format que la sauvegarde
//                             du dimanche (outils/admin/sauvegarde-lib.js), compressé. Effacée par le coffre après 35 j.
//   medias/<période>/<chemin>~<génération>   photos, vidéos… : seulement les nouvelles, et tout de nouveau au début de
//                             chaque période de 2 mois. Effacés après 90 jours : une photo supprimée par une famille
//                             disparaît donc aussi du coffre en 3 mois au plus (promesse de la page Confidentialité).
//   compta/<chemin>~<génération>   factures et pièces comptables, copiées une fois, gardées 10 ans.
// Les effacements sont faits par les règles du coffre lui-même, jamais d'ici.
//
// La base est lue par l'API REST avec une date de lecture unique : la copie est l'image exacte d'un seul instant, une
// lecture facturée par document, et les documents rangés sous un parent absent sont compris (listCollections depuis
// chaque document lu ne les voit pas).
const crypto = require('crypto');
const zlib = require('zlib');
const { once } = require('events');
const { finished } = require('stream/promises');

const DOCUMENT = 'interne/sauvegarde'; // champ « coffre » : jamais restauré, déjà lu par la surveillance
const DOMAINE_TABLETTES = '@tablettes.papote-famille.web.app';
const COMPTA = /^gestion\/(ventes|archives|attestations|depenses|stock)\//;
const PAGE = 100; // un document pèse jusqu'à 1 Mo
const PARALLELE = 8;
const DUREE_MAX = 25 * 60e3; // sur 30 min : le reste des photos part la nuit suivante
const DUREE_LONGUE = 20 * 60e3;
const RETARD = 48 * 3600e3;

const nomCopie = (ms) => `papote-${new Date(ms).toISOString().slice(0, 19).replace(/[:T]/g, '-')}`;
// Périodes de 2 mois : 2027-01, 2027-03, 2027-05…
function periode(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() - (d.getUTCMonth() % 2) + 1).padStart(2, '0')}`;
}
const cheminCoffre = (f, p) => (COMPTA.test(f.name) ? `compta/${f.name}~${f.metadata.generation}` : `medias/${p}/${f.name}~${f.metadata.generation}`);

// ---------- Lecture de la base (API REST) ----------
// Une valeur de l'API → le format des sauvegardes (« encoder » de sauvegarde-lib.js ; coffre.essai.js le vérifie).
function valeur(v) {
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) {
    const [, secondes, fraction = ''] = /^([^.Z]+)(?:\.(\d+))?Z$/.exec(v.timestampValue);
    const ns = Number(fraction.padEnd(9, '0'));
    return { '@type': 'timestamp', ms: Date.parse(`${secondes}Z`) + Math.floor(ns / 1e6), ns: ns % 1e6 };
  }
  if ('geoPointValue' in v) return { '@type': 'geo', lat: v.geoPointValue.latitude || 0, lon: v.geoPointValue.longitude || 0 };
  if ('referenceValue' in v) return { '@type': 'ref', chemin: v.referenceValue.split('/documents/')[1] };
  if ('bytesValue' in v) return { '@type': 'bytes', base64: v.bytesValue };
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(valeur);
  if ('mapValue' in v) {
    const sortie = champs(v.mapValue.fields);
    return Object.prototype.hasOwnProperty.call(sortie, '@type') ? { '@type': 'map', valeurs: sortie } : sortie;
  }
  throw new Error(`type de valeur inconnu : ${Object.keys(v).join(', ')}`);
}
function champs(fields) {
  const sortie = {};
  for (const [k, v] of Object.entries(fields || {})) sortie[k] = valeur(v);
  return sortie;
}
// Un document entier : même protection de la clé « @type » qu'une carte.
const donnees = (fields) => valeur({ mapValue: { fields } });

async function appeler(url, options, essais = 4) {
  for (let i = 1; ; i += 1) {
    let r;
    try { r = await fetch(url, options); } catch (e) { if (i >= essais) throw e; }
    if (r && r.ok) return r.json();
    if (r && (i >= essais || (r.status < 500 && r.status !== 429))) throw new Error(`${new URL(url).hostname} : ${r.status} ${(await r.text()).slice(0, 200)}`);
    await new Promise((ok) => setTimeout(ok, 1000 * 2 ** i));
  }
}

// Tous les documents de la base à l'instant « instant », dans l'ordre des chemins.
async function* documents({ projet, base, jeton, instant, page = PAGE }) {
  const emulateur = process.env.FIRESTORE_EMULATOR_HOST;
  const racine = `projects/${projet}/databases/${base}/documents`;
  const url = `${emulateur ? `http://${emulateur}` : 'https://firestore.googleapis.com'}/v1/${racine}:runQuery`;
  let dernier = null;
  for (;;) {
    const lignes = await appeler(url, {
      method: 'POST',
      headers: { authorization: `Bearer ${await jeton()}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        readTime: new Date(instant).toISOString(),
        structuredQuery: {
          from: [{ allDescendants: true }], orderBy: [{ field: { fieldPath: '__name__' } }], limit: page,
          ...(dernier ? { startAt: { values: [{ referenceValue: dernier }], before: false } } : {}),
        },
      }),
    });
    const docs = lignes.filter((l) => l.document).map((l) => l.document);
    for (const d of docs) yield { chemin: d.name.split('/documents/')[1], donnees: donnees(d.fields) };
    if (docs.length < page) return;
    dernier = docs[docs.length - 1].name;
  }
}

// ---------- Comptes ----------
// Comme lireComptes (sauvegarde-lib.js). Empreintes des mots de passe : seulement celles des comptes « appels » des
// tablettes (mot de passe tiré au hasard, jamais choisi par quelqu'un) ; sans elles, il faudrait réinstaller chaque
// tablette après une perte totale.
async function lireComptes(auth) {
  const comptes = [];
  const empreintes = [];
  let suite;
  do {
    const r = await auth.listUsers(1000, suite);
    for (const u of r.users) {
      comptes.push({
        uid: u.uid, email: u.email || null, emailVerified: !!u.emailVerified, displayName: u.displayName || null,
        photoURL: u.photoURL || null, disabled: !!u.disabled, customClaims: u.customClaims || null,
        providers: u.providerData.map((p) => ({ providerId: p.providerId, uid: p.uid, email: p.email || null, displayName: p.displayName || null })),
        creeLe: u.metadata.creationTime || null,
      });
      if (u.passwordHash && (u.email || '').endsWith(DOMAINE_TABLETTES)) empreintes.push({ uid: u.uid, hash: u.passwordHash, sel: u.passwordSalt || null });
    }
    suite = r.pageToken;
  } while (suite);
  comptes.sort((a, b) => (a.uid < b.uid ? -1 : 1));
  return { comptes, empreintes };
}

// Paramètres de hachage du projet : sans eux, les empreintes ne servent à rien. Rend null s'ils ne sont pas lisibles.
async function lireHachage({ projet, jeton }) {
  const j = await appeler(`https://identitytoolkit.googleapis.com/admin/v2/projects/${projet}/config`, { headers: { authorization: `Bearer ${await jeton()}` } });
  const h = j.signIn && j.signIn.hashConfig;
  return h && h.signerKey ? { algorithm: 'SCRYPT', base64_signer_key: h.signerKey, base64_salt_separator: h.saltSeparator, rounds: h.rounds, mem_cost: h.memoryCost } : null;
}

// ---------- Dépôt ----------
// Dépose des lignes JSON compressées ; rend { lignes, octets, sha256 } du contenu NON compressé (comme entete.json).
async function deposer(coffre, chemin, objets) {
  const gzip = zlib.createGzip();
  const sortie = coffre.file(chemin).createWriteStream({
    resumable: true, contentType: 'application/gzip', metadata: { storageClass: 'NEARLINE' }, preconditionOpts: { ifGenerationMatch: 0 },
  });
  const fin = finished(gzip.pipe(sortie));
  fin.catch(() => {}); // relevée plus bas ; jamais « non gérée » pendant la lecture
  let erreur = null;
  sortie.on('error', (e) => { erreur = e; gzip.destroy(e); });
  gzip.on('error', () => {});
  const hash = crypto.createHash('sha256');
  let lignes = 0;
  let octets = 0;
  try {
    for await (const o of objets) {
      if (erreur) throw erreur;
      const t = Buffer.from(`${JSON.stringify(o)}\n`);
      hash.update(t);
      octets += t.length;
      lignes += 1;
      if (!gzip.write(t)) await Promise.race([once(gzip, 'drain'), fin]);
    }
    gzip.end();
    await fin;
  } catch (e) {
    sortie.destroy(); // rien n'est créé dans le coffre tant que l'envoi n'est pas fini
    throw erreur || e;
  }
  return { lignes, octets, sha256: hash.digest('hex') };
}

// Déjà dans le coffre : refusé par « seulement si absent » (412), ou par le droit d'effacer que nous n'avons pas (403).
const dejaLa = (e) => e.code === 412 || (e.code === 403 && /storage\.objects\.delete|retention/i.test(e.message || ''));

// Copie de Google à Google (rien ne passe par ici). Toutes les métadonnées sont redonnées : changer de classe de
// stockage effacerait sinon le type et le jeton du lien de téléchargement, dont l'adresse est écrite dans la base.
async function copier(coffre, f, p) {
  const m = f.metadata;
  try {
    await f.copy(coffre.file(cheminCoffre(f, p)), {
      storageClass: COMPTA.test(f.name) ? 'ARCHIVE' : 'COLDLINE',
      contentType: m.contentType, cacheControl: m.cacheControl, contentDisposition: m.contentDisposition, metadata: m.metadata || {},
      preconditionOpts: { ifGenerationMatch: 0 },
    });
    return 1;
  } catch (e) {
    if (dejaLa(e)) return 0;
    if (e.code === 404) return 0; // effacé par la famille depuis la liste
    throw e;
  }
}

async function copierFichiers({ coffre, fichiers, curseur, maintenant, limite, noter, horloge }) {
  const p = periode(maintenant);
  // Une heure de recouvrement : un fichier en cours d'envoi la veille n'est jamais sauté.
  const depuis = curseur && curseur.periode === p ? curseur.jusque - 3600e3 : 0;
  const quand = (f) => Date.parse(f.metadata.timeCreated);
  const aCopier = fichiers.filter((f) => quand(f) >= depuis).sort((a, b) => quand(a) - quand(b));
  let copies = 0;
  let octets = 0;
  let i = 0;
  for (; i < aCopier.length && horloge() < limite; i += PARALLELE) {
    const paquet = aCopier.slice(i, i + PARALLELE);
    const faits = await Promise.all(paquet.map((f) => copier(coffre, f, p)));
    faits.forEach((n, k) => { copies += n; if (n) octets += Number(paquet[k].metadata.size) || 0; });
    if (i % (PARALLELE * 50) === 0) await noter({ periode: p, jusque: quand(paquet[paquet.length - 1]) });
  }
  const restants = Math.max(0, aCopier.length - i);
  if (aCopier.length) await noter({ periode: p, jusque: quand(aCopier[Math.min(i, aCopier.length) - 1] || aCopier[0]) });
  return { copies, octets, restants };
}

// ---------- La copie d'une nuit ----------
// recul : la base est lue telle qu'elle était 10 s plus tôt, Google refuse une date de lecture en avance sur son horloge.
async function copieDeLaNuit({ db, auth, bucket, coffre, projet, base, jeton, logger = console, maintenant = Date.now(), horloge = Date.now, page, recul = 10e3, hachage = () => lireHachage({ projet, jeton }) }) {
  const { Timestamp, FieldValue } = require('firebase-admin/firestore');
  const ref = db.doc(DOCUMENT);
  const noter = (coffreChamps) => ref.set({ coffre: coffreChamps }, { merge: true });
  const debut = horloge();
  const avant = ((await ref.get()).data() || {}).coffre || {};
  if (!avant.premierEssai) await noter({ premierEssai: Timestamp.fromMillis(maintenant) });
  try {
    const nom = nomCopie(maintenant);
    const dossier = `base/${nom}`;
    const docs = await deposer(coffre, `${dossier}/documents.jsonl.gz`, documents({ projet, base, jeton, instant: maintenant - recul, page }));
    if (!docs.lignes) throw new Error('la base lue est vide');
    const { comptes: listeComptes, empreintes } = await lireComptes(auth);
    const comptes = await deposer(coffre, `${dossier}/comptes.jsonl.gz`, listeComptes);
    let parametres = null;
    if (empreintes.length) {
      parametres = await hachage().catch((e) => { logger.warn('Coffre : paramètres de hachage illisibles', e.message); return null; });
      await deposer(coffre, `${dossier}/mots-de-passe.jsonl.gz`, [{ hachage: parametres }, ...empreintes]);
    }
    const [tous] = await bucket.getFiles({ autoPaginate: true });
    const presents = tous.filter((f) => !f.name.endsWith('/'));
    const p = periode(maintenant);
    const fichiers = await deposer(coffre, `${dossier}/fichiers.jsonl.gz`, presents.map((f) => ({
      chemin: f.name, coffre: cheminCoffre(f, p), generation: String(f.metadata.generation), md5: f.metadata.md5Hash || null,
      taille: Number(f.metadata.size), type: f.metadata.contentType || null, meta: f.metadata.metadata || null,
    })));
    const entete = {
      version: 2, le: new Date(maintenant).toISOString(), projet, base, configBase: base, documents: docs, comptes, fichiers,
      motsDePasse: empreintes.length ? { comptes: empreintes.length, hachage: !!parametres } : null,
      gestion: null, photos: true, periode: p, complete: true,
    };
    await coffre.file(`${dossier}/entete.json`).save(JSON.stringify(entete, null, 1), {
      resumable: false, contentType: 'application/json', metadata: { storageClass: 'NEARLINE' }, preconditionOpts: { ifGenerationMatch: 0 },
    });

    const medias = await copierFichiers({
      coffre, fichiers: presents, curseur: avant.curseur, maintenant, horloge, limite: debut + DUREE_MAX, noter: (curseur) => noter({ curseur }),
    });
    // Comptes de tablettes dont Google ne rend pas l'empreinte : le compte des fonctions n'a pas le droit de la lire.
    const tablettes = listeComptes.filter((c) => (c.email || '').endsWith(DOMAINE_TABLETTES)).length;
    const bilan = {
      nom, documents: docs.lignes, comptes: comptes.lignes, octets: docs.octets, fichiers: fichiers.lignes,
      copies: medias.copies, octetsCopies: medias.octets, restants: medias.restants,
      sansMotDePasse: parametres ? tablettes - empreintes.length : tablettes, duree: horloge() - debut,
    };
    await noter({ ...bilan, derniereReussie: Timestamp.fromMillis(maintenant), erreur: FieldValue.delete(), dernierEchec: FieldValue.delete() });
    logger.info('Coffre : copie de la nuit déposée', bilan);
    return bilan;
  } catch (e) {
    await noter({ dernierEchec: Timestamp.fromMillis(maintenant), erreur: String(e.message).slice(0, 300) }).catch(() => null);
    throw e;
  }
}

// ---------- État de Papote (surveillance.js) ----------
// Rien tant que le coffre n'est pas ouvert. Une nuit ratée : orange, sans e-mail (elle réessaie la nuit suivante) ;
// plus de 48 h sans réussite : rouge et UN e-mail.
function constat(c, maintenant, { ms, heureParis }) {
  if (!c || !c.premierEssai) return null;
  const reussie = ms(c.derniereReussie);
  const depuis = reussie || ms(c.premierEssai);
  const ligne = (etat, texte) => ({ sujet: 'coffre', titre: 'Copie de secours', etat, texte });
  if (maintenant - depuis > RETARD) {
    return {
      ligne: ligne('panne', reussie ? `Aucune depuis le ${heureParis(reussie)}.` : 'Aucune copie réussie.'),
      probleme: { cle: `coffre:${reussie || 0}`, titre: 'La copie de secours ne se fait plus',
        detail: `${reussie ? `La dernière réussie date du ${heureParis(reussie)}.` : 'Aucune copie réussie depuis la mise en route.'} ${c.erreur ? `Raison : ${c.erreur}. ` : ''}Papote marche normalement et les copies déjà faites sont intactes. Donnez ce message à Claude.` },
    };
  }
  if (c.erreur) return { ligne: ligne('attention', `Pas faite le ${heureParis(ms(c.dernierEchec))}, nouvel essai la nuit prochaine.`) };
  if (c.restants) return { ligne: ligne('attention', `Base à jour, encore ${c.restants} photos et vidéos à copier la nuit prochaine.`) };
  if (c.sansMotDePasse) return { ligne: ligne('attention', `À jour, mais sans les accès de ${c.sansMotDePasse} tablette${c.sansMotDePasse > 1 ? 's' : ''}. Le dire à Claude.`) };
  if (c.duree > DUREE_LONGUE) return { ligne: ligne('attention', 'À jour, mais elle devient longue. Le dire à Claude.') };
  return { ligne: ligne('ok', `À jour : dernière le ${heureParis(reussie)}.`) };
}

// ---------- La fonction planifiée (index.js) ----------
// Chaque nuit à 3 h 30. À part de tachesHoraires : elle peut durer, et ne doit ni retarder ni tuer les autres.
// C'est la 3e tâche planifiée : la dernière gratuite chez Google.
function planifier() {
  const { onSchedule } = require('firebase-functions/v2/scheduler');
  const { logger } = require('firebase-functions/v2');
  return onSchedule({ schedule: '30 3 * * *', timeZone: 'Europe/Paris', timeoutSeconds: 1800, memory: '1GiB', maxInstances: 1 }, async () => {
    const nom = (process.env.BUCKET_COFFRE || '').trim();
    if (!nom) return null;
    const { db, BASE_FIRESTORE, BUCKET_STORAGE, restaurationEnCours } = require('./base');
    if (await restaurationEnCours()) { logger.warn('Coffre : restauration en cours, pas de copie cette nuit.'); return null; }
    const admin = require('firebase-admin');
    const identite = admin.credential.applicationDefault();
    return copieDeLaNuit({
      db: db(), auth: admin.auth(), bucket: admin.storage().bucket(BUCKET_STORAGE), coffre: admin.storage().bucket(nom),
      projet: process.env.GCLOUD_PROJECT, base: BASE_FIRESTORE, jeton: async () => (await identite.getAccessToken()).access_token, logger,
    });
  });
}

module.exports = { planifier, copieDeLaNuit, constat, _test: { valeur, donnees, documents, periode, cheminCoffre, copierFichiers, dejaLa, nomCopie, deposer } };
