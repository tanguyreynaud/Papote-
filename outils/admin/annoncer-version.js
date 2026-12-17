// Annonce aux tablettes qu'une nouvelle version de Papote est publiée : écrit config/version
// (lu en direct par les tablettes, qui vont aussitôt chercher la mise à jour).
// Lancé par installation/publier-mise-a-jour.ps1 après la publication des fichiers de version.
//   node annoncer-version.js --stable 99 --test 100
// Clé d'administration : %USERPROFILE%\.papote\cle-admin-firebase.json (jamais dans le dépôt).
const os = require('os');
const path = require('path');
const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const { ouvrirBase } = require('./base');

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? Number(process.argv[i + 1]) || null : null;
}

const keyPath = process.env.PAPOTE_CLE_ADMIN
  || path.join(os.homedir(), '.papote', 'cle-admin-firebase.json');
const app = admin.initializeApp({ credential: admin.credential.cert(require(keyPath)) });

(async () => {
  const db = await ouvrirBase(app);
  await db.doc('config/version').set({
    stable: arg('stable'),
    test: arg('test'),
    publieeLe: FieldValue.serverTimestamp(),
  });
  console.log('Nouvelle version annoncée aux tablettes.');
  // Qui va la recevoir ? Dit tout de suite, en clair (qui-recoit.js). Une lecture ratée n'empêche rien.
  try {
    const { quiRecoit, sansComptesAppels } = require('./qui-recoit');
    const snap = await db.collectionGroup('members').where('role', '==', 'tablette').get();
    const familles = new Map();
    const tablettes = await Promise.all(snap.docs.map(async (d) => {
      const fid = d.ref.parent.parent.id;
      if (!familles.has(fid)) familles.set(fid, db.doc(`families/${fid}`).get().then((f) => f.get('name') || fid).catch(() => fid));
      const maj = d.get('maj') || {};
      const vu = d.get('lastOnline');
      return { fid, jumelage: d.get('pairing') || d.get('code') || null, nom: await familles.get(fid), version: d.get('appVersion') || null, code: maj.code || null, canal: maj.canal || null, vu: vu && vu.toMillis ? vu.toMillis() : null };
    }));
    const { tablettes: principales, appels } = sansComptesAppels(tablettes);
    const r = quiRecoit(principales, { stable: arg('stable'), test: arg('test') });
    console.log('');
    for (const l of r.lignes) console.log(r.alerte && /^ATTENTION|^Pour l'essayer|^ou la donner/.test(l) ? `!!! ${l}` : l);
    // Pour reconnaître chaque fiche (Tanguy, 17/12 : « l'autre je ne sais pas ce que c'est ») : famille, version, canal,
    // dernière connexion. Affichage seulement : rien n'est compté autrement.
    console.log('Détail :');
    for (const t of principales) {
      const vu = t.vu ? new Date(t.vu).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }) : 'jamais';
      console.log(`  - ${t.nom} : version ${t.version || '?'}, canal ${t.canal || 'non remonté'}, dernière connexion ${vu}`);
    }
    if (appels.length) console.log(`  (+ ${appels.length} fiche(s) « compte des appels », normales, pas comptées : ${appels.map((t) => t.nom).join(', ')})`);
  } catch (e) {
    console.log(`(Liste des tablettes illisible : ${e.message})`);
  }
  process.exit(0);
})().catch((e) => {
  console.error(`Annonce impossible : ${e.message}`);
  process.exit(1);
});
