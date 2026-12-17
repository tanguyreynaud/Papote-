// Fiches « tablette » de chaque famille, en détail, pour reconnaître une fiche en trop. LECTURE SEULE :
// ce script n'écrit et n'efface rien.
//
//   node fiches-tablette.js
//
// Pour chaque fiche : famille, identifiant, nom, date d'entrée, code utilisé, adresse du compte, dernière
// connexion, version, ce qui est rangé sous la fiche (jetons, relevés SIM…), et le compte de connexion
// correspondant (existe-t-il, créé quand, dernière connexion).
// Clé d'administration : %USERPROFILE%\.papote\cle-admin-firebase.json (jamais dans le dépôt).
const os = require('os');
const path = require('path');
const admin = require('firebase-admin');
const { ouvrirBase } = require('./base');

const keyPath = process.env.PAPOTE_CLE_ADMIN
  || path.join(os.homedir(), '.papote', 'cle-admin-firebase.json');
const app = admin.initializeApp({ credential: admin.credential.cert(require(keyPath)) });
const date = (v) => (v && v.toDate ? v.toDate().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }) : 'jamais');

(async () => {
  const db = await ouvrirBase(app);
  const snap = await db.collectionGroup('members').where('role', '==', 'tablette').get();
  console.log(`${snap.size} fiche(s) tablette, base ${db.databaseId}\n`);
  for (const d of snap.docs) {
    const m = d.data();
    const fid = d.ref.parent.parent.id;
    const fam = await db.doc(`families/${fid}`).get();
    const sous = await d.ref.listCollections();
    const contenu = [];
    for (const c of sous) contenu.push(`${c.id} (${(await c.count().get()).data().count})`);
    let compte = 'aucun compte de connexion avec cet identifiant';
    try {
      const u = await admin.auth(app).getUser(d.id);
      compte = `compte ${u.email || 'sans adresse'}, créé le ${new Date(u.metadata.creationTime).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })}, `
        + `dernière connexion ${u.metadata.lastSignInTime ? new Date(u.metadata.lastSignInTime).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }) : 'jamais'}`;
    } catch (e) { if (e.code !== 'auth/user-not-found') compte = `compte illisible (${e.message})`; }
    console.log(`Famille « ${fam.get('name') || '?'} » (${fid})`);
    console.log(`  fiche ${d.id} : nom « ${m.name || '?'} », entrée le ${date(m.joinedAt)}, code ${m.code || m.pairing || '-'}`);
    console.log(`  version ${m.appVersion || '?'}, canal ${(m.maj && m.maj.canal) || 'non remonté'}, en ligne ${date(m.lastOnline)}, vue ${date(m.lastSeen)}`);
    console.log(`  peut appeler : ${m.canCall ? 'oui' : 'non'} ; champs : ${Object.keys(m).sort().join(', ')}`);
    console.log(`  rangé sous la fiche : ${contenu.join(', ') || 'rien'}`);
    console.log(`  ${compte}\n`);
  }
  process.exit(0);
})().catch((e) => { console.error(`Lecture impossible : ${e.message}`); process.exit(1); });
