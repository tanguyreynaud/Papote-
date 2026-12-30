// Accès de Papote à firebase-admin, en un seul endroit. Depuis sa version 14, « require('firebase-admin') » ne donne
// plus rien d'utile (admin.auth(), admin.firestore()… ont été retirés) : tout passe par firebase-admin/app, /auth,
// /firestore, etc. Ce fichier redonne les mêmes appels au reste du code. Il marche avec la version 13 comme avec la 14 :
// revenir à l'ancienne version ne demande de changer que package.json et package-lock.json.
// Le banc de l'appli (tests/app-famille/banc.js, branche de l'appli) cherche ce fichier sous ce nom : ne pas le renommer.
// Chaque partie n'est chargée qu'au premier appel, comme avant (démarrage à froid des fonctions).
const appli = require('firebase-admin/app');

const firestore = (app) => require('firebase-admin/firestore').getFirestore(app);
for (const nom of ['FieldValue', 'FieldPath', 'Timestamp', 'GeoPoint']) {
  Object.defineProperty(firestore, nom, { enumerable: true, get: () => require('firebase-admin/firestore')[nom] });
}

module.exports = {
  initializeApp: appli.initializeApp,
  credential: { applicationDefault: appli.applicationDefault, cert: appli.cert },
  firestore,
  auth: (app) => require('firebase-admin/auth').getAuth(app),
  storage: (app) => require('firebase-admin/storage').getStorage(app),
  messaging: (app) => require('firebase-admin/messaging').getMessaging(app),
  appCheck: (app) => require('firebase-admin/app-check').getAppCheck(app),
};
