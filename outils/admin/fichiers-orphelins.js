// Fichiers Storage des familles qui ne servent plus à rien (19/12). LECTURE SEULE : rien n'est effacé.
//
//   node fichiers-orphelins.js
//
// Jusqu'au 19/12, supprimer un envoi n'effaçait pas ses fichiers : la règle d'effacement de storage-eu.rules
// lisait la base « europe », illisible depuis Storage, et l'appli taisait le refus. Depuis, le serveur les efface
// (functions/menage-fichiers.js), mais les anciens sont restés.
// Un fichier de families/{fid}/media/ ou families/{fid}/voix/ est « orphelin » quand son nom n'apparaît dans
// AUCUN document de la famille (envois, rappels, anniversaires, membres, la famille elle-même). Les photos du
// chemin de secours (posts/{id}/media/…) ne sont pas lues : ce sont des copies dans la base, pas des liens.
// Les voix, rangées par leur texte, peuvent resservir à un message identique plus tard : listées à part.
// Effacer : seulement sur l'accord de Tanguy, à la main dans la console ou avec un autre outil.
// Clé d'administration : %USERPROFILE%\.papote\cle-admin-firebase.json (jamais dans le dépôt).
const fs = require('fs');
const os = require('os');
const path = require('path');
const admin = require('firebase-admin');
const { getFirestore } = require('firebase-admin/firestore');
const { ouvrirBase } = require('./base');

const keyPath = process.env.PAPOTE_CLE_ADMIN
  || path.join(os.homedir(), '.papote', 'cle-admin-firebase.json');
if (!fs.existsSync(keyPath)) {
  console.error(`Clé introuvable : ${keyPath}`);
  process.exit(1);
}
const app = admin.initializeApp({ credential: admin.credential.cert(require(keyPath)) });

const SOUS_COLLECTIONS = ['posts', 'reminders', 'birthdays', 'members', 'calls', 'compteurs'];
const ko = (o) => `${(o / 1024).toFixed(1)} Ko`;

/** Classe les fichiers d'une famille : { utilises, orphelins } selon le texte de ses documents. */
function classer(fichiers, texte) {
  const utilises = [];
  const orphelins = [];
  for (const f of fichiers) {
    const nom = path.posix.basename(f.name);
    (texte.includes(nom) || texte.includes(encodeURIComponent(f.name)) ? utilises : orphelins).push(f);
  }
  return { utilises, orphelins };
}

async function texteDeLaFamille(db, fid) {
  const morceaux = [];
  const fam = await db.doc(`families/${fid}`).get();
  if (!fam.exists) return null;
  morceaux.push(JSON.stringify(fam.data()));
  for (const c of SOUS_COLLECTIONS) {
    const snap = await db.collection(`families/${fid}/${c}`).get();
    for (const d of snap.docs) morceaux.push(JSON.stringify(d.data()));
  }
  return morceaux.join('\n');
}

(async () => {
  const db = await ouvrirBase(app);
  const config = await getFirestore(app).doc('config/base').get();
  const nomBucket = (config.exists && config.get('bucket')) || process.env.PAPOTE_BUCKET;
  if (!nomBucket) throw new Error('Bucket inconnu (config/base.bucket vide) : PAPOTE_BUCKET=… pour le donner.');
  const bucket = admin.storage(app).bucket(nomBucket);
  const [tous] = await bucket.getFiles({ prefix: 'families/' });
  const parFamille = new Map();
  for (const f of tous) {
    const m = /^families\/([^/]+)\/(media|voix)\/[^/]+$/.exec(f.name);
    if (!m) continue;
    if (!parFamille.has(m[1])) parFamille.set(m[1], { media: [], voix: [] });
    parFamille.get(m[1])[m[2]].push(f);
  }
  console.log(`Bucket ${nomBucket}, base ${db.databaseId} : ${parFamille.size} famille(s) avec des fichiers. Rien n'est effacé.\n`);
  let total = 0;
  let octets = 0;
  for (const [fid, { media, voix }] of parFamille) {
    const texte = await texteDeLaFamille(db, fid);
    if (texte == null) {
      const n = media.length + voix.length;
      const o = [...media, ...voix].reduce((s, f) => s + Number(f.metadata.size || 0), 0);
      console.log(`Famille ${fid} : N'EXISTE PLUS, ${n} fichier(s), ${ko(o)}`);
      total += n; octets += o;
      continue;
    }
    const nom = JSON.parse(texte.split('\n')[0]).name || fid;
    const m = classer(media, texte);
    const v = classer(voix, texte);
    console.log(`Famille ${nom} (${fid})`);
    console.log(`  Photos et vidéos : ${media.length} fichier(s), ${m.orphelins.length} sans envoi`);
    for (const f of m.orphelins) {
      console.log(`    ${f.name} · ${f.metadata.contentType || '?'} · ${ko(Number(f.metadata.size || 0))} · ${String(f.metadata.timeCreated || '').slice(0, 10)}`);
    }
    console.log(`  Voix : ${voix.length} fichier(s), ${v.orphelins.length} sans message ni rappel (${ko(v.orphelins.reduce((s, f) => s + Number(f.metadata.size || 0), 0))})`);
    total += m.orphelins.length + v.orphelins.length;
    octets += [...m.orphelins, ...v.orphelins].reduce((s, f) => s + Number(f.metadata.size || 0), 0);
  }
  console.log(`\nEn tout : ${total} fichier(s) qui ne servent plus, ${ko(octets)}.`);
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });

module.exports = { classer };
