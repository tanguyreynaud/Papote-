// Ce PC, relié à Papote depuis Papote Admin (28/12) : remplace la clé d'administration, qui ouvrait tout Papote.
// Le PC tire sa clé au hasard et la garde dans %USERPROFILE%\.papote\cle-pc.json ; Papote n'en connaît que l'empreinte, et
// elle ne sert qu'à noter une tablette et à lui donner sa clé (functions/postes.js). Sans dépendance : aucun npm install.
//   node poste.js --verifier : crée la clé au besoin. « RELIE », « ATTENTE » (un responsable doit l'autoriser), « A-RELIER<tab>empreinte »,
//   « QUI<tab>empreinte » (autorisé, mais personne de connecté), « SANS-DROIT » ou « INJOIGNABLE<tab>raison ».
// La clé ne suffit pas : Papote Admin donne un laissez-passer à la personne connectée (PAPOTE_PASSE, jamais écrit sur le disque).
// Chargé par preparer-tablette.js et outils/admin/cle-tablette.js quand le PC n'a pas la clé d'administration.
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DOSSIER = path.join(process.env.USERPROFILE || os.homedir(), '.papote');
const FICHIER = path.join(DOSSIER, 'cle-pc.json');
const ADRESSE = process.env.PAPOTE_POSTE_URL || 'https://europe-west1-papote-famille.cloudfunctions.net/posteTablette';

function lireCle() {
  try {
    const { cle } = JSON.parse(fs.readFileSync(FICHIER, 'utf8'));
    return /^[A-Za-z0-9_-]{43}$/.test(cle) ? cle : null;
  } catch { return null; }
}
function cleDuPc() {
  const deja = lireCle();
  if (deja) return deja;
  const cle = crypto.randomBytes(32).toString('base64url');
  fs.mkdirSync(DOSSIER, { recursive: true });
  fs.writeFileSync(FICHIER, JSON.stringify({ cle }), { mode: 0o600 });
  return cle;
}
const empreinte = (cle) => crypto.createHash('sha256').update(cle).digest('hex');

// Réponse du serveur { lignes, code, cleTablette? }, ou une erreur dont le message se montre tel quel.
async function appeler(action, donnees = {}) {
  let r;
  let corps;
  try {
    r = await fetch(ADRESSE, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(30000),
      body: JSON.stringify({ data: { cle: lireCle(), passe: process.env.PAPOTE_PASSE, action, ...donnees } }),
    });
    corps = await r.json();
  } catch {
    throw new Error('Papote ne répond pas : vérifiez internet, puis réessayez.');
  }
  if (corps.error) throw Object.assign(new Error(corps.error.message || 'Papote a répondu une erreur.'), { statut: corps.error.status });
  return corps.result;
}

module.exports = { FICHIER, existe: () => !!lireCle(), appeler };

if (require.main === module && process.argv.includes('--verifier')) {
  const cle = cleDuPc();
  appeler('verifier').then((r) => console.log(r.attente ? 'ATTENTE'
    : r.personne === 'ok' ? 'RELIE' : r.personne === 'sans-droit' ? 'SANS-DROIT' : `QUI\t${empreinte(cle)}`))
    .catch((e) => console.log(e.statut === 'PERMISSION_DENIED' ? `A-RELIER\t${empreinte(cle)}` : `INJOIGNABLE\t${e.message}`));
}
