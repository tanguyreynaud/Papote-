// Famille d'essai pour une tablette d'essai du stock (Tanguy, 29/12 : essayer la T-004 sans toucher à la famille de Mamie).
//
//   node famille-essai.js --email=<compte du responsable> [--tablette=T-004] [--en-ligne]
//
// Sans --en-ligne : dit ce qui serait fait et n'écrit rien. Crée une famille à part et sa commande offerte « sur la box »
// (sans carte SIM), déjà notée remise : la tablette allumée y entre seule à son prochain code (15 min au plus).
// Refuse une tablette qui n'est pas notée « essai », ou déjà dans une famille ou une commande.
// Pour l'enlever : admin, fiche de la famille, « Supprimer la famille ». Essai : functions/parcours/famille-essai.parcours.js.
// Clé d'administration : %USERPROFILE%\.papote\cle-admin-firebase.json (jamais dans le dépôt).
'use strict';

const NOM = 'Essai T-004';

async function preparer({ db, auth, FieldValue, email, tablette = 'T-004', nom = NOM, enLigne = false, code, invite }) {
  const compte = await auth.getUserByEmail(String(email || '').trim().toLowerCase());
  const fiches = (await db.collection('stock').where('ref', '==', tablette).get()).docs;
  if (fiches.length !== 1) throw new Error(`${tablette} : ${fiches.length} fiche(s) dans le stock.`);
  const famille = db.doc(`families/essai-${tablette.toLowerCase()}`);
  const commande = db.collection('commandes').doc(`offerte-essai-${tablette.toLowerCase()}`);
  await db.runTransaction(async (tx) => {
    const [t, f, c, i] = await tx.getAll(fiches[0].ref, famille, commande, db.doc(`invites/${invite}`));
    if (t.get('essai') !== true) throw new Error(`${tablette} n'est pas une tablette d'essai.`);
    if (t.get('commande') || t.get('fid')) throw new Error(`${tablette} est déjà dans une commande ou une famille.`);
    if (!t.get('serieAndroid')) throw new Error(`${tablette} n'a pas de n° de série : installez-la d'abord.`);
    if (f.exists || c.exists || i.exists) throw new Error('La famille d\'essai existe déjà.');
    if (!enLigne) return;
    const le = FieldValue.serverTimestamp();
    tx.create(famille, {
      name: nom, code: invite, createdBy: compte.uid, createdAt: le, rev: 1, essai: true, volumeSonnerie: 100, luminosite: 70,
      options: { sos: true, lecture: true, rappelsAccueil: true, meteo: true, jeux: { paires: true, mots: true } },
      abonnement: { statut: 'offert', formule: 'wifi', majLe: le, par: 'famille d\'essai' },
      installation: { etape: 'fini', preparee: true, commande: commande.id, debut: le },
    });
    tx.create(db.doc(`invites/${invite}`), { fid: famille.id, createdBy: compte.uid });
    tx.create(famille.collection('members').doc(compte.uid), {
      uid: compte.uid, email: compte.email.toLowerCase(), name: (compte.displayName || 'Tanguy').split(' ')[0], role: 'famille',
      status: 'active', code: invite, canCall: true, joinedAt: le,
    });
    tx.create(commande, {
      offerte: true, essai: true, code, nom, email: null, telephone: null, formule: 'wifi', tablette: 'incluse', livraison: null,
      expedition: 'envoyee', envoyeeLe: le, fid: famille.id, creeLe: le, creePar: 'famille-essai.js',
    });
    // L'état et la note « essai » du stock ne changent pas.
    tx.update(t.ref, { commande: commande.id, majLe: le });
  });
  return { fid: famille.id, commande: commande.id };
}

module.exports = { preparer };

if (require.main === module) {
  (async () => {
    const lire = (n) => (process.argv.find((a) => a.startsWith(`--${n}=`)) || '').slice(n.length + 3) || undefined;
    const enLigne = process.argv.includes('--en-ligne');
    if (!lire('email')) throw new Error('--email manque.');
    const admin = require('firebase-admin');
    const { FieldValue } = require('firebase-admin/firestore');
    const { nouveauCode } = require('../../functions/abonnement');
    const cle = process.env.PAPOTE_CLE_ADMIN || require('path').join(require('os').homedir(), '.papote', 'cle-admin-firebase.json');
    const app = admin.initializeApp({ credential: admin.credential.cert(require(cle)) });
    const db = await require('./base').ouvrirBase(app);
    const r = await preparer({ db, auth: admin.auth(), FieldValue, email: lire('email'), tablette: lire('tablette'), enLigne, code: nouveauCode(), invite: nouveauCode() });
    console.log(enLigne ? `Fait : famille ${r.fid}, commande ${r.commande}.` : `Rien n'est écrit. Avec --en-ligne : famille ${r.fid}, commande ${r.commande}.`);
    process.exit(0);
  })().catch((e) => { console.error(e.message); process.exit(1); });
}
