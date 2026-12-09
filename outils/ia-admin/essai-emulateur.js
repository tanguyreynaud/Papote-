// Essai de l'assistant de l'admin (functions/ia-admin.js) sur l'émulateur Firestore, avec un faux modèle :
// la vraie fonction lit une fausse base réaliste (donnees-essai.js) et on vérifie, pour chaque vraie question
// (questions.js), que la fiche « État de Papote » envoyée au modèle contient de quoi répondre juste, qu'aucune donnée
// personnelle ne part, que la conversation suit, et qu'une seule écriture est faite (le compteur du jour).
// Aucun appel à Anthropic, aucun coût.
//
//   cd functions && npx --yes firebase-tools@14 emulators:exec --only firestore --project demo-papote \
//     --config parcours/firebase.json "node ../outils/ia-admin/essai-emulateur.js [fichier-de-la-fiche.md]"
'use strict';
const path = require('path');
const fs = require('fs');
const F = path.join(__dirname, '..', '..', 'functions');
if (!process.env.FIRESTORE_EMULATOR_HOST) { console.error('À lancer dans l\'émulateur (voir en tête du fichier).'); process.exit(2); }
const admin = require(path.join(F, 'node_modules', 'firebase-admin'));
admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'demo-papote' });
const db = admin.firestore();
const { creer } = require(path.join(F, 'ia-admin'))._test;
const { donnees } = require('./donnees-essai');
const QUESTIONS = require('./questions');

const PRIVE = ['Julie Martin', 'Sophie Bernard', 'Claire Dupont', 'Paul Garnier', 'Nicolas Faure', 'Isabelle Morel', 'Bernard Rival', 'Bruno Lefèvre',
  '@exemple.fr', '06 11 22 33 44', '06 12 34 56 78', '07 45 12 34 56', '07 51 23 45 67', 'rue de la Gare', 'rue des Lilas', 'place du Marché', 'Jaunac',
  'BV60P-', '893315', 'cus_', 'Visa', '@tablettes.mapapote.fr', 'exemple.invalid'];

(async () => {
  const maintenant = Date.now();
  // Base vide puis fausse base.
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${process.env.GCLOUD_PROJECT || 'demo-papote'}/databases/(default)/documents`, { method: 'DELETE' });
  const docs = donnees(maintenant);
  await Promise.all(Object.entries(docs).map(([chemin, d]) => db.doc(chemin).set(d)));

  const appels = [];
  const client = () => ({ messages: { create: async (corps) => { appels.push(corps); return { content: [{ type: 'text', text: `Réponse d'essai. [Fiche](#tablette/T-006)` }] }; } } });
  const iaAdmin = creer({ db: () => db, client, maintenant: () => maintenant, signalerCle: async () => {} });
  const avant = await db.collection('iaAdminQuota').get();

  let echecs = 0;
  let historique = [];
  for (const [i, x] of QUESTIONS.entries()) {
    if (!x.suite) historique = [];
    const r = await iaAdmin({ auth: { uid: 'u-admin', token: { admin: true } }, data: { question: x.q, historique } });
    const corps = appels[appels.length - 1];
    const fiche = corps.system[2].text;
    const manque = x.faits.filter((f) => !new RegExp(f).test(fiche));
    const fuite = PRIVE.filter((p) => JSON.stringify(corps).includes(p));
    const suiteOk = !x.suite || corps.messages.length === 3;
    const ok = r.ok && !manque.length && !fuite.length && suiteOk;
    if (!ok) echecs += 1;
    console.log(`${ok ? 'OK  ' : 'RATÉ'} ${String(i + 1).padStart(2)}. ${x.q}${manque.length ? `\n       manque : ${manque.join(' | ')}` : ''}${fuite.length ? `\n       FUITE : ${fuite.join(', ')}` : ''}${suiteOk ? '' : '\n       la conversation ne suit pas'}`);
    historique = [...historique, { q: x.q, r: r.reponse }];
  }
  const fiche = appels[0].system[2].text;
  if (process.argv[2]) fs.writeFileSync(process.argv[2], `${fiche}\n`);
  // Une seule écriture : le compteur du jour.
  const quota = await db.collection('iaAdminQuota').get();
  const n = quota.docs.reduce((s, d) => s + (d.get('n') || 0), 0);
  if (avant.size !== 0 || n !== QUESTIONS.length) { echecs += 1; console.log(`RATÉ compteur du jour : ${n} au lieu de ${QUESTIONS.length}`); }
  const taille = JSON.stringify(appels[0]).length;
  console.log(`\n${QUESTIONS.length - echecs}/${QUESTIONS.length} questions ont dans la fiche de quoi répondre juste, sans donnée personnelle.`);
  console.log(`Taille de la fiche : ${fiche.length} caractères (~${Math.round(fiche.length / 3.5)} jetons) ; requête complète ~${Math.round(taille / 3.5)} jetons.`);
  process.exit(echecs ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
