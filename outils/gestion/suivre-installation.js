// Dit à Papote Admin où en est une installation (28/12, Tanguy : « voir les tablettes en train d'être installées et reprendre »).
// Lancé à part par installation\installer-fenetre.ps1 : l'installation ne l'attend jamais. Aucune réponse n'est lue, et un
// échec (pas d'internet) est sans conséquence, le prochain envoi remet tout à jour.
// PAPOTE_SUIVI = base64 de { serie, modele, etape (2 à 5), essai, etat ('en-cours', 'arretee', 'finie'), raisons }.
// PC relié : par le serveur (posteTablette, action « suivi »). PC avec la clé d'administration : la même fiche
// suiviInstallations/{série} écrite d'ici. Règles recopiées dans functions/suivi-installation.js : les changer ENSEMBLE.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const cle = process.env.PAPOTE_CLE_ADMIN || path.join(os.homedir(), '.papote', 'cle-admin-firebase.json');
const texte = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

function fiche(d, avant, maintenant = Date.now()) {
  const etat = d.etat === 'arretee' ? 'arretee' : 'en-cours';
  return {
    serie: d.serie, modele: texte(d.modele, 80), etat, etape: Math.min(5, Math.max(2, Number(d.etape) || 3)), essai: d.essai === true,
    raisons: etat === 'arretee' ? (Array.isArray(d.raisons) ? d.raisons : []).slice(0, 5).map((r) => texte(r, 200)).filter(Boolean) : [],
    pc: texte(d.pc, 40), qui: texte(d.qui, 60), debutLe: (avant && avant.debutLe) || maintenant, vuLe: maintenant,
  };
}

async function avecLaCle(d) {
  let admin; let firestore;
  try { admin = require('firebase-admin'); firestore = require('firebase-admin/firestore'); } catch {
    const dossier = path.join(__dirname, '..', 'admin', 'node_modules', 'firebase-admin');
    admin = require(dossier); firestore = require(path.join(dossier, 'lib', 'firestore'));
  }
  admin.initializeApp({ credential: admin.credential.cert(require(cle)) });
  let db = admin.firestore();
  const base = (await db.doc('config/base').get()).get('database');
  if (typeof base === 'string' && base && base !== '(default)') db = firestore.getFirestore(admin.app(), base);
  const ref = db.collection('suiviInstallations').doc(d.serie);
  if (d.etat === 'finie') await ref.delete();
  else await ref.set(fiche({ ...d, pc: os.hostname() }, (await ref.get()).data()));
}

module.exports = { fiche };

if (require.main === module) {
  (async () => {
    const d = JSON.parse(Buffer.from(process.env.PAPOTE_SUIVI || '', 'base64').toString('utf8'));
    d.raisons = [].concat(d.raisons || []);
    if (!/^[A-Za-z0-9._:-]{4,40}$/.test(d.serie)) return;
    if (fs.existsSync(cle)) await avecLaCle(d);
    else if (require('./poste').existe()) await require('./poste').appeler('suivi', d);
  })().then(() => process.exit(0), () => process.exit(1));
}
