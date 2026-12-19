// Badge « stockage » posé sur TOUS les comptes membres d'une famille (19/12, voir functions/badge-stockage.js).
//
//   node poser-badges.js           essai à blanc : dit ce qui changerait, n'écrit rien
//   node poser-badges.js --oui     écrit les badges
//
// À lancer une fois après la publication des fonctions et avant celle des règles Storage : les téléphones restés
// sur une ancienne copie de l'appli ne demandent pas leur badge, ils l'ont ainsi tout de suite. Et après une
// restauration de sauvegarde (les déclencheurs se taisent pendant, les badges ne sont pas recalculés).
// Seul le badge « stk » change ; les autres (admin…) sont gardés.
// Clé d'administration : %USERPROFILE%\.papote\cle-admin-firebase.json (jamais dans le dépôt).
const fs = require('fs');
const os = require('os');
const path = require('path');
const admin = require('firebase-admin');
const { ouvrirBase } = require('./base');
const { calculer, appliquer, meme } = require('../../functions/badge-calcul');

const keyPath = process.env.PAPOTE_CLE_ADMIN
  || path.join(os.homedir(), '.papote', 'cle-admin-firebase.json');
const ecrire = process.argv.includes('--oui');
if (!fs.existsSync(keyPath)) {
  console.error(`Clé introuvable : ${keyPath}`);
  process.exit(1);
}
const app = admin.initializeApp({ credential: admin.credential.cert(require(keyPath)) });

(async () => {
  const db = await ouvrirBase(app);
  const auth = admin.auth(app);
  const snap = await db.collectionGroup('members').select('uid').get();
  const uids = [...new Set(snap.docs.map((d) => d.get('uid') || d.id))].sort();
  console.log(`${uids.length} compte(s) membres, base ${db.databaseId}${ecrire ? '' : ' (essai à blanc : rien n\'est écrit)'}\n`);
  let changes = 0;
  let echecs = 0;
  for (const uid of uids) {
    try {
      const badge = await calculer(db, uid);
      let actuel = null;
      try { actuel = ((await auth.getUser(uid)).customClaims || {}).stk || null; } catch (e) { if (e.code !== 'auth/user-not-found') throw e; continue; }
      const vide = !badge.m.length;
      if (vide ? !actuel : meme(actuel, badge)) continue;
      changes++;
      console.log(`${uid} : ${vide ? 'badge retiré' : `membre ${badge.m.length}, dépôt ${badge.e.length}, responsable ${badge.r.length}`}`);
      if (ecrire) await appliquer(auth, uid, badge);
    } catch (e) {
      echecs++;
      console.error(`${uid} : ÉCHEC ${e.message}`);
    }
  }
  console.log(`\n${changes} compte(s) ${ecrire ? 'mis à jour' : 'à mettre à jour (relancer avec --oui)'}, ${echecs} échec(s).`);
  process.exit(echecs ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
